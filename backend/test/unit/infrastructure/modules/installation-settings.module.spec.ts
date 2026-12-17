import { describe, expect, it } from 'vitest';

import { ChangeLogLevelUseCase } from '@application/diagnostics';
import { PinoLogLevelControl } from '@adapter/outbound/logging/pino-log-level-control';
import type { AppConfig, RawEnvironment } from '@infra/config/environment';
import type { InstallationBoot } from '@infra/config/installation-settings/boot';
import { catalogOf, loaderOf, validatorOf } from '@infra/config/installation-settings/boot';
import { layered, resolveBootSettings } from '@infra/config/installation-settings/boot-settings';
import type { RuntimeListener } from '@infra/config/installation-settings/live-settings';
import { LiveSettings } from '@infra/config/installation-settings/live-settings';
import { InstallationSettingsBoot } from '@infra/modules/installation-settings.module';
import { ENGINE_ENVIRONMENTS } from '@infra/modules/engines';
import { exampleEnvironment } from '../../../support/fixtures/example-environment';
import { LogBuffer, OPERATOR } from '../../../support/fakes/log-buffer';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

const CATALOG = catalogOf(ENGINE_ENVIRONMENTS);

/** The boot, the configuration in force and the logger of a backend, as the platform wires them. */
function wire(
  input: {
    commandLine?: Record<string, string>;
    stored?: Record<string, string>;
    envOnly?: boolean;
  } = {},
) {
  const environment = exampleEnvironment();
  const settings = resolveBootSettings({
    catalog: CATALOG,
    environment,
    commandLine: input.commandLine ?? {},
    stored: input.stored ?? {},
    envOnly: input.envOnly ?? false,
    validate: validatorOf(ENGINE_ENVIRONMENTS),
  });
  const raw = layered(environment, settings.accepted, settings.commandLine) as RawEnvironment;
  const config = loaderOf(ENGINE_ENVIRONMENTS)(raw);
  const boot: InstallationBoot = { catalog: CATALOG, settings, raw };
  const live = new LiveSettings(
    settings,
    CATALOG,
    config,
    validatorOf(ENGINE_ENVIRONMENTS),
    loaderOf(ENGINE_ENVIRONMENTS),
  );
  const log = new RecordingLogger(config.logLevel);
  const buffer = new LogBuffer();
  const control = new PinoLogLevelControl(log.logger, config);
  const levels = new ChangeLogLevelUseCase(buffer.reading, control, buffer.trail, buffer.clock);
  const subject = new InstallationSettingsBoot(boot, live, levels, log.logger);
  return { boot, live, log, levels, config, subject };
}

describe('what the boot made of the configuration, said once the container is up (ADR-033)', () => {
  it('says how many values came from the command line and the table, their names, and whether it was ignored — S-17, S-137', () => {
    const { log, subject } = wire({
      commandLine: { RC_WORKFLOW_MAX_DEPTH: '3', OIDC_AUDIENCE: 'cli-audience-secretish' },
      stored: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '31' },
    });

    subject.onModuleInit();

    expect(log.withOp('installationSettings.boot')).toEqual([
      expect.objectContaining({
        level: 'info',
        commandLine: 2,
        stored: 1,
        commandLineKeys: ['RC_WORKFLOW_MAX_DEPTH', 'OIDC_AUDIENCE'],
        storedKeys: ['RC_WORKFLOW_MAX_RUNS_PER_HOUR'],
        tableIgnored: false,
      }),
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('cli-audience-secretish');
    expect(JSON.stringify(log.lines)).not.toContain('"31"');
  });

  it('says the table was ignored under --env-only — S-137, S-80', () => {
    const { log, subject } = wire({
      envOnly: true,
      stored: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '31' },
    });

    subject.onModuleInit();

    expect(log.withOp('installationSettings.boot')[0]).toMatchObject({
      stored: 0,
      tableIgnored: true,
    });
  });

  it('warns once per stored value set aside, with the reason and never the value — S-12, S-13', () => {
    const { log, subject } = wire({
      stored: {
        RC_SESSION_MAX_CONCURRENT: 'not-a-number-123',
        DATABASE_URL: 'postgres://stored:pw@h/db',
      },
    });

    subject.onModuleInit();

    expect(log.withOp('installationSettings.rejected')).toEqual([
      expect.objectContaining({ level: 'warn', key: 'DATABASE_URL', reason: 'fileOnly' }),
      expect.objectContaining({
        level: 'warn',
        key: 'RC_SESSION_MAX_CONCURRENT',
        reason: 'invalid',
      }),
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('not-a-number-123');
    expect(JSON.stringify(log.lines)).not.toContain('postgres://stored');
  });

  it('warns about the variables the table holds that this backend does not know — S-14', () => {
    const { log, subject } = wire({ stored: { RC_GONE_AWAY: 'x', RC_ALSO_GONE: 'y' } });

    subject.onModuleInit();

    expect(log.withOp('installationSettings.unknown')).toEqual([
      expect.objectContaining({ level: 'warn', keys: ['RC_GONE_AWAY', 'RC_ALSO_GONE'] }),
    ]);
  });

  it('warns about nothing when every stored value was used', () => {
    const { log, subject } = wire({ stored: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '31' } });

    subject.onModuleInit();

    expect(log.lines.filter((line) => line.level === 'warn')).toEqual([]);
  });

  it('says which variables changed in execution, never their values — S-26', () => {
    const { live, log, subject } = wire();
    subject.onModuleInit();

    live.applyRuntime({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '7319' });

    expect(log.withOp('installationSettings.applied')).toEqual([
      expect.objectContaining({ keys: ['RC_WORKFLOW_MAX_RUNS_PER_HOUR'] }),
    ]);
    // Every field but the clock's, which may hold any digits.
    const said = log
      .withOp('installationSettings.applied')
      .map((line) => Object.entries(line).filter(([field]) => field !== 'time'));
    expect(JSON.stringify(said)).not.toContain('7319');
  });

  it('puts the logger at a LOG_LEVEL the screen changed — S-75', () => {
    const { live, log, levels, subject } = wire();
    subject.onModuleInit();

    live.applyRuntime({ LOG_LEVEL: 'warn' });

    expect(log.logger.level).toBe('warn');
    expect(levels.state()).toMatchObject({
      current: 'warn',
      configured: 'warn',
      elevatedSince: null,
    });
  });

  it('keeps a raise an operator made when LOG_LEVEL changes — S-76', async () => {
    const { live, log, levels, subject } = wire();
    subject.onModuleInit();
    await levels.change(OPERATOR, 'trace');

    live.applyRuntime({ LOG_LEVEL: 'warn' });

    expect(log.logger.level).toBe('trace');
    expect(levels.state()).toMatchObject({
      current: 'trace',
      configured: 'warn',
      changedBy: OPERATOR.value,
    });
  });

  it('leaves the level alone when another runtime variable changes', () => {
    const { live, log, subject, config } = wire();
    subject.onModuleInit();

    live.applyRuntime({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '31' });

    expect(log.logger.level).toBe((config as AppConfig).logLevel);
  });

  it('takes a level it does not know before the change for info', () => {
    const { boot, log, levels } = wire();
    let heard: RuntimeListener = () => undefined;
    const live = {
      onRuntimeChange: (listener: RuntimeListener) => {
        heard = listener;
      },
    } as unknown as LiveSettings;
    log.logger.level = 'info';
    new InstallationSettingsBoot(boot, live, levels, log.logger).onModuleInit();

    heard(['LOG_LEVEL'], { LOG_LEVEL: 'loud' });

    expect(levels.state().current).toBe(levels.state().configured);
  });
});
