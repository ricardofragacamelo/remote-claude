import { describe, expect, it } from 'vitest';

import type { AppConfig } from '@infra/config/environment';
import { catalogOf, loaderOf, validatorOf } from '@infra/config/installation-settings/boot';
import { layered, resolveBootSettings } from '@infra/config/installation-settings/boot-settings';
import type { ConfigurationValidator } from '@infra/config/installation-settings/boot-settings';
import { assignInPlace, LiveSettings } from '@infra/config/installation-settings/live-settings';
import { ENGINE_ENVIRONMENTS } from '@infra/modules/engines';
import { exampleEnvironment } from '../../../../support/fixtures/example-environment';

const CATALOG = catalogOf(ENGINE_ENVIRONMENTS);
const validate = validatorOf(ENGINE_ENVIRONMENTS);
const load = loaderOf(ENGINE_ENVIRONMENTS);

interface Boot {
  readonly environment?: Record<string, string>;
  readonly commandLine?: Record<string, string>;
  readonly stored?: Record<string, string>;
  readonly envOnly?: boolean;
  readonly validator?: ConfigurationValidator;
}

/** A process booted as `platform.module.ts` boots it, from `.env.example` and what the test adds. */
function boot(options: Boot = {}) {
  const environment = { ...exampleEnvironment(), ...options.environment };
  const settings = resolveBootSettings({
    catalog: CATALOG,
    environment,
    commandLine: options.commandLine ?? {},
    stored: options.stored ?? {},
    envOnly: options.envOnly ?? false,
    validate,
  });
  const config = load(layered(environment, settings.accepted, settings.commandLine));
  const live = new LiveSettings(settings, CATALOG, config, options.validator ?? validate, load);
  const heard: { keys: readonly string[]; before: Readonly<Record<string, string | undefined>> }[] =
    [];
  live.onRuntimeChange((keys, before) => heard.push({ keys, before }));
  return { live, config, heard, environment };
}

describe('the configuration of the process on the screen (ADR-033)', () => {
  describe('the sources of this boot', () => {
    it('tells the command line, the environment, the value in force and the refusals apart', () => {
      const { live } = boot({
        commandLine: { RC_WORKFLOW_MAX_DEPTH: '3' },
        stored: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30', RC_SESSION_MAX_CONCURRENT: '0' },
      });

      expect(live.tableIgnored).toBe(false);
      expect(live.commandLineOf('RC_WORKFLOW_MAX_DEPTH')).toBe('3');
      expect(live.commandLineOf('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBeUndefined();
      expect(live.environmentOf('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBe('60');
      expect(live.inEffectOf('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBe('30');
      expect(live.inEffectOf('RC_WORKFLOW_MAX_DEPTH')).toBe('3');
      expect(live.rejectedAtBootOf('RC_SESSION_MAX_CONCURRENT')).toBe('invalid');
      expect(live.rejectedAtBootOf('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBeNull();
    });

    it('forgets a refusal at boot once told — S-56', () => {
      const { live } = boot({ stored: { RC_SESSION_MAX_CONCURRENT: '0' } });

      live.clearRejection('RC_SESSION_MAX_CONCURRENT');

      expect(live.rejectedAtBootOf('RC_SESSION_MAX_CONCURRENT')).toBeNull();
    });

    it('says the table is ignored under --env-only — S-80', () => {
      expect(boot({ envOnly: true }).live.tableIgnored).toBe(true);
    });
  });

  describe('what a value would break', () => {
    it('finds nothing wrong with a variable nobody declared, or with no value for it', () => {
      const { live } = boot();

      expect(live.problemOf({ RC_NOPE: 'x' }, 'RC_NOPE')).toBeNull();
      expect(live.problemOf({}, 'RC_SESSION_MAX_CONCURRENT')).toBeNull();
    });

    it.each(['1', '100'])('accepts a number at the edge of its schema (%s) — S-33', (value) => {
      expect(
        boot().live.problemOf({ RC_SESSION_MAX_CONCURRENT: value }, 'RC_SESSION_MAX_CONCURRENT'),
      ).toBeNull();
    });

    it('refuses a number below the floor with the floor — S-34', () => {
      expect(
        boot().live.problemOf({ RC_SESSION_MAX_CONCURRENT: '0' }, 'RC_SESSION_MAX_CONCURRENT'),
      ).toEqual({
        rule: 'min',
        min: 1,
      });
    });

    it('refuses a number above the ceiling with the ceiling — S-34', () => {
      expect(
        boot().live.problemOf({ RC_SESSION_MAX_CONCURRENT: '101' }, 'RC_SESSION_MAX_CONCURRENT'),
      ).toEqual({
        rule: 'max',
        max: 100,
      });
    });

    it('refuses a duration written wrong as a format — S-35', () => {
      expect(
        boot().live.problemOf({ RC_WORKFLOW_MAX_TIMEOUT: '48x' }, 'RC_WORKFLOW_MAX_TIMEOUT'),
      ).toEqual({
        rule: 'format',
      });
    });

    it.each(['abc', '', '2.5'])('refuses %j for a whole number as a format — S-39', (value) => {
      expect(
        boot().live.problemOf({ RC_SESSION_MAX_CONCURRENT: value }, 'RC_SESSION_MAX_CONCURRENT'),
      ).toEqual({
        rule: 'format',
      });
    });

    it('refuses a word out of the list as an option — S-36', () => {
      expect(boot().live.problemOf({ LOG_LEVEL: 'loud' }, 'LOG_LEVEL')).toEqual({ rule: 'option' });
    });

    it('accepts an empty ceiling where empty means none — S-38', () => {
      expect(
        boot().live.problemOf({ RC_WORKFLOW_MAX_COST_USD: '' }, 'RC_WORKFLOW_MAX_COST_USD'),
      ).toBeNull();
    });

    it('refuses a default of a rule above its maximum as a relation, naming the maximum — S-37', () => {
      const { live } = boot({
        environment: {
          RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '1800000',
          RC_PERMISSION_RULE_MAX_LIFETIME_MS: '3600000',
        },
      });

      expect(
        live.problemOf(
          { RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '7200000' },
          'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS',
        ),
      ).toEqual({ rule: 'relation', related: 'RC_PERMISSION_RULE_MAX_LIFETIME_MS' });
    });

    it('reports a maximum lowered under the default as a relation on the maximum — S-37', () => {
      expect(
        boot().live.problemOf(
          { RC_PERMISSION_RULE_MAX_LIFETIME_MS: '3600000' },
          'RC_PERMISSION_RULE_MAX_LIFETIME_MS',
        ),
      ).toEqual({ rule: 'relation', related: 'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS' });
    });

    it('checks a value against the other values stored — S-60', () => {
      const { live } = boot({
        environment: {
          RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '1800000',
          RC_PERMISSION_RULE_MAX_LIFETIME_MS: '86400000',
        },
      });
      const stored = { RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS: '7200000' };

      expect(live.problemOf(stored, 'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS')).toBeNull();
      expect(
        live.problemOf(
          { ...stored, RC_PERMISSION_RULE_MAX_LIFETIME_MS: '3600000' },
          'RC_PERMISSION_RULE_MAX_LIFETIME_MS',
        ),
      ).toEqual({ rule: 'relation', related: 'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS' });
    });

    it('leaves out the stored values the boot set aside, and those of file variables — S-12, S-13', () => {
      const { live } = boot({ stored: { RC_SESSION_MAX_CONCURRENT: '0' } });

      expect(
        live.problemOf(
          {
            RC_SESSION_MAX_CONCURRENT: '0',
            DATABASE_URL: 'nonsense',
            RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30',
          },
          'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        ),
      ).toBeNull();
    });

    it('checks against the command line of this boot — S-125', () => {
      const { live } = boot({ commandLine: { RC_SESSION_MIN_CONCURRENT: '5' } });

      expect(
        live.problemOf({ RC_SESSION_MAX_CONCURRENT: '4' }, 'RC_SESSION_MAX_CONCURRENT'),
      ).toEqual({
        rule: 'relation',
        related: 'RC_SESSION_MIN_CONCURRENT',
      });
    });

    it('finds nothing in a problem that names no variable', () => {
      const vague: ConfigurationValidator = (raw) =>
        raw['RC_WORKFLOW_MAX_DEPTH'] === '9' ? ['out of order'] : [];
      const { live } = boot({ validator: vague });

      expect(live.problemOf({ RC_WORKFLOW_MAX_DEPTH: '9' }, 'RC_WORKFLOW_MAX_DEPTH')).toBeNull();
    });

    it('takes a number problem with no bound broken for a format', () => {
      const picky: ConfigurationValidator = (raw) =>
        raw['RC_WORKFLOW_MAX_DEPTH'] === '7' ? ['RC_WORKFLOW_MAX_DEPTH: not that one'] : [];
      const { live } = boot({ validator: picky });

      expect(live.problemOf({ RC_WORKFLOW_MAX_DEPTH: '7' }, 'RC_WORKFLOW_MAX_DEPTH')).toEqual({
        rule: 'format',
      });
    });

    it('takes an option problem with a listed word for a format', () => {
      const picky: ConfigurationValidator = (raw) =>
        raw['LOG_LEVEL'] === 'warn' ? ['LOG_LEVEL: not now'] : [];
      const { live } = boot({ validator: picky });

      expect(live.problemOf({ LOG_LEVEL: 'warn' }, 'LOG_LEVEL')).toEqual({ rule: 'format' });
    });
  });

  describe('putting a runtime value in force', () => {
    it('changes the very object every module holds, and tells who listens — S-26, S-65', () => {
      const { live, config, heard } = boot();
      const ceilings = config.workflow.ceilings;

      live.applyRuntime({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30', RC_WORKFLOW_MAX_SESSIONS: '50' });

      expect(ceilings).toBe(config.workflow.ceilings);
      expect(ceilings).toMatchObject({ maxRunsPerHour: 30, maxSessions: 50 });
      expect(live.inEffectOf('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBe('30');
      expect(heard).toEqual([
        {
          keys: ['RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'RC_WORKFLOW_MAX_SESSIONS'],
          before: expect.objectContaining({
            RC_WORKFLOW_MAX_RUNS_PER_HOUR: '60',
            RC_WORKFLOW_MAX_SESSIONS: '200',
          }),
        },
      ]);
    });

    it('puts the ceilings of a webhook in force in the object the caller holds — plan 37, D-27', () => {
      const { live, config } = boot();
      const webhook = config.webhook;

      live.applyRuntime({ RC_WEBHOOK_TIMEOUT_MS: '2500', RC_WEBHOOK_MAX_RESPONSE_BYTES: '4096' });

      expect(config.webhook).toBe(webhook);
      expect(webhook).toEqual({ timeoutMs: 2_500, maxResponseBytes: 4_096 });
    });

    it('puts the cadence of the schedules in force in the object the job holds — plan 37, D-27', () => {
      const { live, config } = boot();
      const workflow = config.workflow;

      live.applyRuntime({ RC_WORKFLOW_SCHEDULE_TICK_MS: '5000' });

      expect(config.workflow).toBe(workflow);
      expect(workflow.scheduleTickMs).toBe(5_000);
    });

    it('keeps the boot value of a restart variable — S-27', () => {
      const { live, config } = boot();

      live.applyRuntime({ OIDC_AUDIENCE: 'somebody-else', RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' });

      expect(live.inEffectOf('OIDC_AUDIENCE')).toBe(exampleEnvironment()['OIDC_AUDIENCE']);
      expect(config.oidc.audience).not.toBe('somebody-else');
    });

    it('lets the command line win over the stored value — S-132', () => {
      const { live, config, heard } = boot({ commandLine: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '7' } });

      live.applyRuntime({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' });

      expect(config.workflow.ceilings.maxRunsPerHour).toBe(7);
      expect(heard).toEqual([]);
    });

    it('does nothing under --env-only — S-81', () => {
      const { live, config, heard } = boot({ envOnly: true });

      live.applyRuntime({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' });

      expect(config.workflow.ceilings.maxRunsPerHour).toBe(60);
      expect(live.inEffectOf('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBe('60');
      expect(heard).toEqual([]);
    });

    it('does nothing when no value in force changes — S-45', () => {
      const { live, heard } = boot({ stored: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' } });

      live.applyRuntime({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' });

      expect(heard).toEqual([]);
    });

    it('puts the environment back once the stored value is gone — S-47, S-78', () => {
      const { live, config, heard } = boot({ stored: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' } });

      live.applyRuntime({});

      expect(config.workflow.ceilings.maxRunsPerHour).toBe(60);
      expect(heard[0]?.keys).toEqual(['RC_WORKFLOW_MAX_RUNS_PER_HOUR']);
      expect(heard[0]?.before['RC_WORKFLOW_MAX_RUNS_PER_HOUR']).toBe('30');
    });

    it('leaves out a stored value the boot set aside — S-12', () => {
      const { live, config } = boot({ stored: { RC_SESSION_MAX_CONCURRENT: '0' } });

      live.applyRuntime({ RC_SESSION_MAX_CONCURRENT: '0' });

      expect(config.session.capacity.ceiling).toBe(10);
    });

    it('moves how long a question of a run waits with the ceiling of its timeout — S-64', () => {
      const { live, config } = boot();

      live.applyRuntime({ RC_WORKFLOW_MAX_TIMEOUT: '1h' });

      expect(config.workflow.ceilings.timeoutMs).toBe(3_600_000);
      expect(config.permission.workflowTimeoutMs).toBe(3_600_000);
    });

    it('changes LOG_LEVEL and tells the level it had before — S-75', () => {
      const { live, config, heard } = boot();

      live.applyRuntime({ LOG_LEVEL: 'warn' });

      expect((config as AppConfig).logLevel).toBe('warn');
      expect(heard[0]).toEqual({
        keys: ['LOG_LEVEL'],
        before: expect.objectContaining({ LOG_LEVEL: 'debug' }),
      });
    });

    it('leaves a value already read by a request that started before the change — S-61', () => {
      const { live, config } = boot();
      const started = config.permission.timeoutMs;

      live.applyRuntime({ RC_PERMISSION_TIMEOUT_MS: String(started + 1000) });

      expect(started).not.toBe(config.permission.timeoutMs);
      expect(config.permission.timeoutMs).toBe(started + 1000);
    });
  });
});

describe('writing a configuration over another in place', () => {
  it('keeps every nested object and array where it is, changing only the leaves', () => {
    const nested = { a: 1, b: 2 };
    const list = ['x', 'y'];
    const target: Record<string, unknown> = { nested, list, same: 'v', gone: { deep: true } };

    assignInPlace(target, { nested: { a: 1, b: 3, c: 4 }, list: ['z'], same: 'v', gone: null });

    expect(target['nested']).toBe(nested);
    expect(nested).toEqual({ a: 1, b: 3, c: 4 });
    expect(target['list']).toBe(list);
    expect(list).toEqual(['z']);
    expect(target['gone']).toBeNull();
  });

  it('replaces a leaf that changes kind', () => {
    const target: Record<string, unknown> = { value: [1], other: 'text', third: { a: 1 } };

    assignInPlace(target, { value: { a: 1 }, other: ['now', 'a', 'list'], third: 'flat' });

    expect(target).toEqual({ value: { a: 1 }, other: ['now', 'a', 'list'], third: 'flat' });
  });
});
