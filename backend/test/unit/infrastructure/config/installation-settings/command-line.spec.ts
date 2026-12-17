import { describe, expect, it } from 'vitest';

import { ConfigurationError } from '@remote-claude/config';
import { settingsArgumentsOf } from '@infra/config/installation-settings/command-line';

const KNOWN = new Set(['RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'DATABASE_URL', 'RC_WORKFLOW_MAX_TIMEOUT']);
const known = (key: string): boolean => KNOWN.has(key);

/** The problems a command line stops the boot with. */
function problemsOf(argv: readonly string[]): readonly string[] {
  try {
    settingsArgumentsOf(argv, known);
  } catch (error) {
    if (error instanceof ConfigurationError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe("the backend's command line (ADR-033)", () => {
  it('says nothing when nothing of it is given', () => {
    expect(settingsArgumentsOf(['node', 'main.js'], known)).toEqual({ set: {}, envOnly: false });
  });

  it('reads --set KEY=VALUE and --set=KEY=VALUE — S-125', () => {
    expect(
      settingsArgumentsOf(
        [
          'node',
          'main.js',
          '--set',
          'RC_WORKFLOW_MAX_RUNS_PER_HOUR=7',
          '--set=RC_WORKFLOW_MAX_TIMEOUT=1h',
        ],
        known,
      ).set,
    ).toEqual({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '7', RC_WORKFLOW_MAX_TIMEOUT: '1h' });
  });

  it('keeps the last --set of a variable given twice — S-126', () => {
    expect(
      settingsArgumentsOf(
        ['--set', 'RC_WORKFLOW_MAX_RUNS_PER_HOUR=7', '--set', 'RC_WORKFLOW_MAX_RUNS_PER_HOUR=9'],
        known,
      ).set,
    ).toEqual({ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '9' });
  });

  it('takes --set KEY= for an empty value, unlike no --set — S-127', () => {
    expect(settingsArgumentsOf(['--set', 'RC_WORKFLOW_MAX_TIMEOUT='], known).set).toEqual({
      RC_WORKFLOW_MAX_TIMEOUT: '',
    });
  });

  it('keeps an = and the spaces of the value — S-127', () => {
    expect(
      settingsArgumentsOf(['--set', 'DATABASE_URL=postgres://u:p@h/db?a=b c'], known).set,
    ).toEqual({ DATABASE_URL: 'postgres://u:p@h/db?a=b c' });
  });

  it('takes --set for a variable the environment alone sets, as the environment does — S-131', () => {
    expect(settingsArgumentsOf(['--set', 'DATABASE_URL=postgres://x'], known).set).toEqual({
      DATABASE_URL: 'postgres://x',
    });
  });

  it('reads --env-only, alone or beside --set — S-80, S-133', () => {
    expect(settingsArgumentsOf(['--env-only'], known)).toEqual({ set: {}, envOnly: true });
    expect(
      settingsArgumentsOf(['--set', 'RC_WORKFLOW_MAX_RUNS_PER_HOUR=7', '--env-only'], known),
    ).toEqual({ set: { RC_WORKFLOW_MAX_RUNS_PER_HOUR: '7' }, envOnly: true });
  });

  it('leaves every other argument to whoever it belongs to', () => {
    expect(settingsArgumentsOf(['--inspect', '--setting', 'x', '--env-onlyish'], known)).toEqual({
      set: {},
      envOnly: false,
    });
  });

  it('stops the boot on a --set of a variable that does not exist, naming it — S-128', () => {
    expect(() => settingsArgumentsOf(['--set', 'RC_NOPE=1'], known)).toThrow(ConfigurationError);
    expect(problemsOf(['--set', 'RC_NOPE=1'])).toEqual([
      '--set RC_NOPE: no variable of the environment is called that',
    ]);
  });

  it.each([
    ['no =', ['--set', 'RC_WORKFLOW_MAX_RUNS_PER_HOUR']],
    ['a lowercase name', ['--set', 'rc_workflow=1']],
    ['nothing after --set', ['--set']],
    ['an empty --set=', ['--set=']],
  ])('stops the boot on a --set with %s — S-130', (_case, argv) => {
    expect(problemsOf(argv)).toEqual([
      `--set ${argv[1]?.replace('--set=', '') ?? ''}: expected KEY=VALUE`,
    ]);
  });

  it('lists every malformed or unknown --set at once — S-128, S-130', () => {
    expect(
      problemsOf(['--set', 'BROKEN', '--set', 'RC_NOPE=1', '--set', 'RC_WORKFLOW_MAX_TIMEOUT=1h']),
    ).toEqual([
      '--set BROKEN: expected KEY=VALUE',
      '--set RC_NOPE: no variable of the environment is called that',
    ]);
  });
});
