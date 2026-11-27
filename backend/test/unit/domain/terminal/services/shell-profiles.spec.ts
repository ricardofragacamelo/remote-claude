import { describe, expect, it } from 'vitest';

import {
  composeShellProfiles,
  DEFAULT_TERMINAL_SETTINGS,
  SHELL_PROFILE_LIMITS,
  shellProfileViolations,
} from '@domain/terminal';
import type { ExecutableState, ShellProfile, TerminalSettings } from '@domain/terminal';

const ACCOUNT: ShellProfile = { name: 'bash', path: '/bin/bash', args: ['-l'], source: 'account' };
const DASH: ShellProfile = { name: 'dash', path: '/bin/dash', args: ['-l'], source: 'detected' };
const NU = { name: 'nu', path: '/opt/nu/bin/nu', args: [] };

function settings(overrides: Partial<TerminalSettings> = {}): TerminalSettings {
  return { ...DEFAULT_TERMINAL_SETTINGS, ...overrides };
}

function executable(...paths: string[]): ReadonlyMap<string, ExecutableState> {
  return new Map(paths.map((path) => [path, 'executable']));
}

describe('composeShellProfiles — plan 12, B-14, D-13', () => {
  it('lists the account shell, the detected ones, then the custom ones', () => {
    expect(composeShellProfiles([ACCOUNT, DASH], [NU]).map((profile) => profile.name)).toEqual([
      'bash',
      'dash',
      'nu',
    ]);
    expect(composeShellProfiles([ACCOUNT, DASH], [NU])[2]?.source).toBe('custom');
  });

  it('lets a custom profile replace a detected one of the same name, never the account one', () => {
    const composed = composeShellProfiles(
      [ACCOUNT, DASH],
      [
        { name: 'dash', path: '/opt/dash', args: [] },
        { name: 'bash', path: '/opt/bash', args: [] },
      ],
    );

    expect(composed).toEqual([
      ACCOUNT,
      { name: 'dash', path: '/opt/dash', args: [], source: 'custom' },
    ]);
  });
});

describe('shellProfileViolations — plan 12, B-14, S-113', () => {
  it('accepts a valid custom profile and a default that names one', () => {
    expect(
      shellProfileViolations(
        settings({ custom: [NU], defaultProfile: 'nu' }),
        [ACCOUNT, DASH],
        executable(NU.path),
      ),
    ).toEqual([]);
  });

  it('accepts no default — the account shell', () => {
    expect(shellProfileViolations(settings(), [ACCOUNT], new Map())).toEqual([]);
  });

  it.each([
    [
      'a relative path',
      { ...NU, path: 'bin/nu' },
      'notAbsolute',
      new Map<string, ExecutableState>(),
    ],
    ['a path that does not exist', NU, 'missing', new Map<string, ExecutableState>()],
    [
      'a path that is not executable',
      NU,
      'notExecutable',
      new Map([[NU.path, 'notExecutable' as const]]),
    ],
    [
      'a path past the ceiling',
      { ...NU, path: `/${'a'.repeat(SHELL_PROFILE_LIMITS.maxPathLength)}` },
      'tooLong',
      new Map<string, ExecutableState>(),
    ],
  ])('refuses %s', (_label, profile, rule, states) => {
    expect(shellProfileViolations(settings({ custom: [profile] }), [ACCOUNT], states)).toEqual([
      { field: 'custom[0].path', rule },
    ]);
  });

  it.each([
    ['an empty name', '   ', 'required'],
    ['a name past the ceiling', 'n'.repeat(SHELL_PROFILE_LIMITS.maxNameLength + 1), 'tooLong'],
    ['a name a detected profile has', 'dash', 'duplicate'],
  ])('refuses %s', (_label, name, rule) => {
    expect(
      shellProfileViolations(
        settings({ custom: [{ ...NU, name }] }),
        [ACCOUNT, DASH],
        executable(NU.path),
      ),
    ).toEqual([{ field: 'custom[0].name', rule }]);
  });

  it('refuses two custom profiles with the same name', () => {
    expect(
      shellProfileViolations(settings({ custom: [NU, NU] }), [ACCOUNT], executable(NU.path)),
    ).toEqual([{ field: 'custom[1].name', rule: 'duplicate' }]);
  });

  it('refuses too many arguments, and each argument past the ceiling', () => {
    const many = Array.from({ length: SHELL_PROFILE_LIMITS.maxArgs + 1 }, () => '-x');
    const long = 'a'.repeat(SHELL_PROFILE_LIMITS.maxArgLength + 1);

    expect(
      shellProfileViolations(
        settings({
          custom: [
            { ...NU, args: many },
            { ...NU, name: 'nu2', args: ['-c', long] },
          ],
        }),
        [ACCOUNT],
        executable(NU.path),
      ),
    ).toEqual([
      { field: 'custom[0].args', rule: 'tooMany' },
      { field: 'custom[1].args[1]', rule: 'tooLong' },
    ]);
  });

  it('refuses more custom profiles than the ceiling, as one violation', () => {
    const custom = Array.from({ length: SHELL_PROFILE_LIMITS.maxCustom + 1 }, (_, index) => ({
      ...NU,
      name: `nu${String(index)}`,
    }));

    expect(shellProfileViolations(settings({ custom }), [ACCOUNT], executable(NU.path))).toEqual([
      { field: 'custom', rule: 'tooMany' },
    ]);
  });

  it('refuses a default that names no profile', () => {
    expect(
      shellProfileViolations(settings({ defaultProfile: 'zsh' }), [ACCOUNT], new Map()),
    ).toEqual([{ field: 'defaultProfile', rule: 'unknown' }]);
  });

  it('accepts a default that names a detected profile', () => {
    expect(
      shellProfileViolations(settings({ defaultProfile: 'dash' }), [ACCOUNT, DASH], new Map()),
    ).toEqual([]);
  });
});
