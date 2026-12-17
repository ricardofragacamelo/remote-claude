import { describe, expect, it } from 'vitest';

import { ConfigurationError } from '@remote-claude/config';
import {
  keysOfProblem,
  layered,
  resolveBootSettings,
} from '@infra/config/installation-settings/boot-settings';
import type { ConfigurationValidator } from '@infra/config/installation-settings/boot-settings';
import { aSettingDefinition } from '../../../../support/builders/installation-setting.builder';

const CATALOG = [
  aSettingDefinition({ key: 'RC_RUNS', apply: 'runtime' }),
  aSettingDefinition({ key: 'RC_DEFAULT_LIFETIME', apply: 'runtime' }),
  aSettingDefinition({ key: 'RC_MAX_LIFETIME', apply: 'runtime' }),
  aSettingDefinition({ key: 'RC_TIMEOUT', apply: 'runtime', kind: 'text' }),
  aSettingDefinition({ key: 'OIDC_AUDIENCE', apply: 'restart', kind: 'text' }),
  aSettingDefinition({ key: 'DATABASE_URL', apply: 'file', fileReason: 'database', secret: true }),
];

/**
 * A validator shaped like `loadConfig`'s: `RC_RUNS` a positive integer, the default lifetime not
 * above the maximum — its message in lowercase, as `parseEnvironment` writes it.
 */
const validate: ConfigurationValidator = (raw) => {
  const problems: string[] = [];
  if (!/^[1-9]\d*$/.test(raw['RC_RUNS'] ?? '')) {
    problems.push('RC_RUNS: invalid input: expected number');
  }
  if (Number(raw['RC_DEFAULT_LIFETIME'] ?? 0) > Number(raw['RC_MAX_LIFETIME'] ?? 0)) {
    problems.push('RC_DEFAULT_LIFETIME: must not be greater than rc_max_lifetime');
  }
  return problems;
};

const ENVIRONMENT = {
  RC_RUNS: '60',
  RC_DEFAULT_LIFETIME: '10',
  RC_MAX_LIFETIME: '20',
  RC_TIMEOUT: '48h',
  OIDC_AUDIENCE: 'old',
  DATABASE_URL: 'postgres://u:p@h/db',
};

function resolve(overrides: Partial<Parameters<typeof resolveBootSettings>[0]> = {}) {
  return resolveBootSettings({
    catalog: CATALOG,
    environment: ENVIRONMENT,
    commandLine: {},
    stored: {},
    envOnly: false,
    validate,
    ...overrides,
  });
}

describe('what the boot uses of the table (ADR-033)', () => {
  it('with no row is the environment, value for value — S-09', () => {
    const boot = resolve();

    expect(boot).toMatchObject({ accepted: {}, unknown: [], tableIgnored: false });
    expect(boot.rejected.size).toBe(0);
    expect(layered(boot.environment, boot.accepted, boot.commandLine)).toEqual(ENVIRONMENT);
  });

  it('takes the rows over the environment, runtime and restart — S-10', () => {
    const boot = resolve({ stored: { RC_RUNS: '30', OIDC_AUDIENCE: 'new' } });

    expect(boot.accepted).toEqual({ RC_RUNS: '30', OIDC_AUDIENCE: 'new' });
    expect(layered(boot.environment, boot.accepted, boot.commandLine)).toMatchObject({
      RC_RUNS: '30',
      OIDC_AUDIENCE: 'new',
    });
  });

  it('takes a stored "" over a 48h of the environment — S-11', () => {
    const boot = resolve({ stored: { RC_TIMEOUT: '' } });

    expect(layered(boot.environment, boot.accepted, boot.commandLine)['RC_TIMEOUT']).toBe('');
  });

  it('sets aside a row the validator refuses, and goes on — S-12', () => {
    const boot = resolve({ stored: { RC_RUNS: '0', OIDC_AUDIENCE: 'new' } });

    expect(boot.accepted).toEqual({ OIDC_AUDIENCE: 'new' });
    expect(boot.rejected).toEqual(new Map([['RC_RUNS', 'invalid']]));
  });

  it('sets aside a row of a variable that became file — S-13', () => {
    const boot = resolve({ stored: { DATABASE_URL: 'postgres://elsewhere' } });

    expect(boot.accepted).toEqual({});
    expect(boot.rejected).toEqual(new Map([['DATABASE_URL', 'fileOnly']]));
  });

  it('ignores a row of a variable that left the catalogue, and lists it — S-14', () => {
    const boot = resolve({ stored: { RC_GONE: 'x', RC_RUNS: '30' } });

    expect(boot.accepted).toEqual({ RC_RUNS: '30' });
    expect(boot.unknown).toEqual(['RC_GONE']);
    expect(boot.rejected.has('RC_GONE')).toBe(false);
  });

  it('sets aside both rows that are only wrong together, and keeps the others — S-15', () => {
    const boot = resolve({
      stored: { RC_DEFAULT_LIFETIME: '50', RC_MAX_LIFETIME: '40', OIDC_AUDIENCE: 'new' },
    });

    expect(boot.accepted).toEqual({ OIDC_AUDIENCE: 'new' });
    expect(boot.rejected).toEqual(
      new Map([
        ['RC_DEFAULT_LIFETIME', 'invalid'],
        ['RC_MAX_LIFETIME', 'invalid'],
      ]),
    );
  });

  it('sets aside only the row in a relation with the environment', () => {
    const boot = resolve({ stored: { RC_DEFAULT_LIFETIME: '50' } });

    expect(boot.rejected).toEqual(new Map([['RC_DEFAULT_LIFETIME', 'invalid']]));
  });

  it('stops the boot on an environment that is itself invalid', () => {
    expect(() => resolve({ environment: { ...ENVIRONMENT, RC_RUNS: 'abc' } })).toThrow(
      ConfigurationError,
    );
  });

  it('stops the boot on a --set that is invalid, even over a valid row — S-129', () => {
    expect(() => resolve({ commandLine: { RC_RUNS: '0' }, stored: { RC_RUNS: '30' } })).toThrow(
      ConfigurationError,
    );
  });

  it('takes --set over a row and the environment — S-125', () => {
    const boot = resolve({ commandLine: { RC_RUNS: '7' }, stored: { RC_RUNS: '30' } });

    expect(layered(boot.environment, boot.accepted, boot.commandLine)['RC_RUNS']).toBe('7');
    expect(boot.commandLine).toEqual({ RC_RUNS: '7' });
  });

  it('uses no row with --env-only, and still says which it could never use — S-80', () => {
    const boot = resolve({
      envOnly: true,
      stored: { RC_RUNS: '30', DATABASE_URL: 'postgres://x', RC_GONE: 'x' },
    });

    expect(boot).toMatchObject({ accepted: {}, tableIgnored: true, unknown: ['RC_GONE'] });
    expect(boot.rejected).toEqual(new Map([['DATABASE_URL', 'fileOnly']]));
  });

  it('takes --set with --env-only, else the environment — S-133', () => {
    const boot = resolve({
      envOnly: true,
      commandLine: { RC_RUNS: '7' },
      stored: { OIDC_AUDIENCE: 'new' },
    });

    expect(layered(boot.environment, boot.accepted, boot.commandLine)).toMatchObject({
      RC_RUNS: '7',
      OIDC_AUDIENCE: 'old',
    });
  });
});

describe('the variables a problem of the validator names', () => {
  it.each([
    ['RC_RUNS: invalid input', ['RC_RUNS']],
    ['RC_RUNS.nested: too big', ['RC_RUNS']],
    [
      'RC_DEFAULT_LIFETIME: must not be greater than rc_max_lifetime',
      ['RC_DEFAULT_LIFETIME', 'RC_MAX_LIFETIME'],
    ],
    [
      'RC_DEFAULT_LIFETIME: must not be greater than RC_MAX_LIFETIME',
      ['RC_DEFAULT_LIFETIME', 'RC_MAX_LIFETIME'],
    ],
    ['something went wrong', []],
    [': must not be greater than rc_x', ['RC_X']],
  ])('%s → %j', (problem, keys) => {
    expect(keysOfProblem(problem)).toEqual(keys);
  });
});

describe('the layers of a configuration', () => {
  it('puts the stored values over the environment and the command line over both', () => {
    expect(
      layered({ A: 'env', B: 'env', C: 'env' }, { B: 'stored', C: 'stored' }, { C: 'cli' }),
    ).toEqual({
      A: 'env',
      B: 'stored',
      C: 'cli',
    });
  });
});
