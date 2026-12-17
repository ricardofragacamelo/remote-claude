import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigurationError } from '@remote-claude/config';
import type { EngineEnvironment } from '@infra/config/environment';
import {
  bootInstallation,
  catalogOf,
  environmentOf,
  loaderOf,
  validatorOf,
} from '@infra/config/installation-settings/boot';
import { ENGINE_ENVIRONMENTS } from '@infra/modules/engines';
import { exampleEnvironment } from '../../../../support/fixtures/example-environment';

const ARGV = ['node', 'main.js'];

/** A reader of the table that hands back `rows` and remembers where it was pointed. */
function readerOf(rows: Record<string, string>) {
  const asked: string[] = [];
  const read = (databaseUrl: string): Promise<Record<string, string>> => {
    asked.push(databaseUrl);
    return Promise.resolve(rows);
  };
  return { read, asked };
}

describe('the boot of the configuration of the installation (ADR-033)', () => {
  beforeEach(() => {
    for (const [key, value] of Object.entries(exampleEnvironment())) {
      vi.stubEnv(key, value);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('with no row is the environment — S-09', async () => {
    const { read } = readerOf({});

    const boot = await bootInstallation(ARGV, ENGINE_ENVIRONMENTS, read);

    expect(boot.settings).toMatchObject({
      accepted: {},
      commandLine: {},
      tableIgnored: false,
      unknown: [],
    });
    expect(boot.raw['RC_WORKFLOW_MAX_RUNS_PER_HOUR']).toBe('60');
    expect(boot.catalog).toEqual(catalogOf(ENGINE_ENVIRONMENTS));
  });

  it('reads the table at DATABASE_URL and puts its rows over the environment — S-10', async () => {
    const { read, asked } = readerOf({
      RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30',
      OIDC_AUDIENCE: 'other',
    });

    const boot = await bootInstallation(ARGV, ENGINE_ENVIRONMENTS, read);

    expect(asked).toEqual([exampleEnvironment()['DATABASE_URL']]);
    expect(boot.raw).toMatchObject({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30', OIDC_AUDIENCE: 'other' });
  });

  it('reads the table where --set DATABASE_URL points — S-131', async () => {
    const { read, asked } = readerOf({});

    await bootInstallation(
      [...ARGV, '--set', 'DATABASE_URL=postgresql://u:p@elsewhere:5432/db'],
      ENGINE_ENVIRONMENTS,
      read,
    );

    expect(asked).toEqual(['postgresql://u:p@elsewhere:5432/db']);
  });

  it('reads no table when no database is named', async () => {
    vi.stubEnv('DATABASE_URL', '');
    const { read, asked } = readerOf({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' });

    await expect(bootInstallation(ARGV, ENGINE_ENVIRONMENTS, read)).rejects.toBeInstanceOf(
      ConfigurationError,
    );
    expect(asked).toEqual([]);
  });

  it('reads no table when the environment does not name a database at all', async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    const { read, asked } = readerOf({});

    await expect(bootInstallation(ARGV, ENGINE_ENVIRONMENTS, read)).rejects.toBeInstanceOf(
      ConfigurationError,
    );
    expect(asked).toEqual([]);
  });

  it('puts --set over the rows and the environment — S-125', async () => {
    const { read } = readerOf({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' });

    const boot = await bootInstallation(
      [...ARGV, '--set', 'RC_WORKFLOW_MAX_RUNS_PER_HOUR=7'],
      ENGINE_ENVIRONMENTS,
      read,
    );

    expect(boot.raw['RC_WORKFLOW_MAX_RUNS_PER_HOUR']).toBe('7');
    expect(boot.settings.commandLine).toEqual({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '7' });
  });

  it('stops on a --set of a variable that does not exist — S-128', async () => {
    await expect(
      bootInstallation([...ARGV, '--set', 'RC_NOPE=1'], ENGINE_ENVIRONMENTS, readerOf({}).read),
    ).rejects.toThrow(ConfigurationError);
  });

  it('stops on a --set the validator refuses, as on an invalid environment — S-129', async () => {
    await expect(
      bootInstallation(
        [...ARGV, '--set', 'RC_SESSION_MAX_CONCURRENT=0'],
        ENGINE_ENVIRONMENTS,
        readerOf({}).read,
      ),
    ).rejects.toThrow(ConfigurationError);
  });

  it('sets aside a row the validator refuses and boots — S-12', async () => {
    const boot = await bootInstallation(
      ARGV,
      ENGINE_ENVIRONMENTS,
      readerOf({ RC_SESSION_MAX_CONCURRENT: 'abc' }).read,
    );

    expect(boot.settings.rejected).toEqual(new Map([['RC_SESSION_MAX_CONCURRENT', 'invalid']]));
    expect(boot.raw['RC_SESSION_MAX_CONCURRENT']).toBe('10');
  });

  it('uses no row with --env-only — S-80', async () => {
    const boot = await bootInstallation(
      [...ARGV, '--env-only'],
      ENGINE_ENVIRONMENTS,
      readerOf({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' }).read,
    );

    expect(boot.settings.tableIgnored).toBe(true);
    expect(boot.raw['RC_WORKFLOW_MAX_RUNS_PER_HOUR']).toBe('60');
  });

  describe('what the environment says', () => {
    it('covers the variables the backend reads, those it only shows, and every engine’s', () => {
      vi.stubEnv('RC_POSTGRES_PASSWORD', 'compose-only');
      vi.stubEnv('RC_PERMISSION_RULE_REMINDER_INTERVAL_MS', '900000');
      const engine: EngineEnvironment = {
        engine: 'test',
        settings: { lines: [], shape: {}, read: () => ({ TEST_ENGINE_HOME: '/opt/test' }) },
        load: () => ({ defaultModel: null }),
      };

      const environment = environmentOf([
        engine,
        { engine: 'bare', load: () => ({ defaultModel: null }) },
      ]);

      expect(environment).toMatchObject({
        RC_WORKFLOW_MAX_RUNS_PER_HOUR: '60',
        RC_POSTGRES_PASSWORD: 'compose-only',
        RC_PERMISSION_RULE_REMINDER_INTERVAL_MS: '900000',
        TEST_ENGINE_HOME: '/opt/test',
      });
    });
  });

  describe('the validator and the loader of the boot', () => {
    it('finds no problem in a valid configuration, and lists them in an invalid one', () => {
      const validate = validatorOf(ENGINE_ENVIRONMENTS);

      expect(validate(exampleEnvironment())).toEqual([]);
      expect(validate({ ...exampleEnvironment(), RC_SESSION_MAX_CONCURRENT: '0' })).toEqual(
        expect.arrayContaining([expect.stringMatching(/^RC_SESSION_MAX_CONCURRENT[.:]/)]),
      );
    });

    it('lets a failure that is not of the configuration through', () => {
      const broken: EngineEnvironment = {
        engine: 'broken',
        load: () => {
          throw new TypeError('engine exploded');
        },
      };

      expect(() => validatorOf([broken])(exampleEnvironment())).toThrow(TypeError);
    });

    it('builds the configuration of the backend from raw values', () => {
      const config = loaderOf(ENGINE_ENVIRONMENTS)({
        ...exampleEnvironment(),
        RC_WORKFLOW_MAX_RUNS_PER_HOUR: '12',
      });

      expect(config.workflow.ceilings.maxRunsPerHour).toBe(12);
    });
  });
});
