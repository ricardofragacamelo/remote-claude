import { isAbsolute } from 'node:path';

/** Where a profile comes from — the account, `/etc/shells`, or the user's own list (D-13). */
export type ShellProfileSource = 'account' | 'detected' | 'custom';

/** A shell a terminal can open with. */
export interface ShellProfile {
  readonly name: string;
  /** Absolute path of the executable. */
  readonly path: string;
  readonly args: readonly string[];
  readonly source: ShellProfileSource;
}

/** A profile the user wrote — never environment variables (D-13): those would undo the B-07 filter. */
export interface CustomShellProfile {
  readonly name: string;
  readonly path: string;
  readonly args: readonly string[];
}

/** What one user saved about the terminal (B-14, B-15). */
export interface TerminalSettings {
  readonly custom: readonly CustomShellProfile[];
  /** `null` = the account's own shell. */
  readonly defaultProfile: string | null;
  readonly shellIntegration: boolean;
}

/** What a user who never saved reads. */
export const DEFAULT_TERMINAL_SETTINGS: TerminalSettings = {
  custom: [],
  defaultProfile: null,
  shellIntegration: true,
};

/** What the disk says about a profile's executable, as the probe saw it. */
export type ExecutableState = 'executable' | 'missing' | 'notExecutable';

/** The ceilings of a saved list — what keeps one row and one response bounded. */
export const SHELL_PROFILE_LIMITS = {
  maxCustom: 32,
  maxNameLength: 64,
  maxPathLength: 4096,
  maxArgs: 32,
  maxArgLength: 1024,
} as const;

/** Which rule a field of a saved profile list broke. */
export type ShellProfileRule =
  | 'required'
  | 'tooLong'
  | 'tooMany'
  | 'duplicate'
  | 'notAbsolute'
  | 'missing'
  | 'notExecutable'
  | 'unknown';

/** One field of the request, and the rule it broke — what `details[]` carries. */
export interface ShellProfileViolation {
  readonly field: string;
  readonly rule: ShellProfileRule;
}

/**
 * The one list a user picks from: the account's shell, the detected ones, then the custom ones, with
 * every name appearing once (D-13).
 *
 * A custom profile is the user's own word and wins over a detected one of the same name — `/etc/shells`
 * can grow after the custom one was saved. The account's shell wins over everything: it is the one
 * profile that always exists.
 */
export function composeShellProfiles(
  builtIn: readonly ShellProfile[],
  custom: readonly CustomShellProfile[],
): readonly ShellProfile[] {
  const account = builtIn.filter((profile) => profile.source === 'account');
  const taken = new Set(account.map((profile) => profile.name));
  const customs = custom
    .filter((profile) => !taken.has(profile.name))
    .map((profile): ShellProfile => ({ ...profile, source: 'custom' }));
  const customNames = new Set(customs.map((profile) => profile.name));
  const detected = builtIn.filter(
    (profile) =>
      profile.source === 'detected' && !taken.has(profile.name) && !customNames.has(profile.name),
  );

  return [...account, ...detected, ...customs];
}

/** The rules of one custom profile's name, against the names already in use. */
function nameViolations(
  field: string,
  name: string,
  used: ReadonlySet<string>,
): readonly ShellProfileViolation[] {
  if (name.trim() === '') {
    return [{ field, rule: 'required' }];
  }
  if (name.length > SHELL_PROFILE_LIMITS.maxNameLength) {
    return [{ field, rule: 'tooLong' }];
  }
  return used.has(name) ? [{ field, rule: 'duplicate' }] : [];
}

/** The rules of one custom profile's executable path. */
function pathViolations(
  field: string,
  path: string,
  states: ReadonlyMap<string, ExecutableState>,
): readonly ShellProfileViolation[] {
  if (path.length > SHELL_PROFILE_LIMITS.maxPathLength) {
    return [{ field, rule: 'tooLong' }];
  }
  if (!isAbsolute(path)) {
    return [{ field, rule: 'notAbsolute' }];
  }

  const state = states.get(path) ?? 'missing';
  return state === 'executable' ? [] : [{ field, rule: state }];
}

/** The rules of one custom profile's arguments. */
function argsViolations(field: string, args: readonly string[]): readonly ShellProfileViolation[] {
  if (args.length > SHELL_PROFILE_LIMITS.maxArgs) {
    return [{ field, rule: 'tooMany' }];
  }
  return args.flatMap((arg, index) =>
    arg.length > SHELL_PROFILE_LIMITS.maxArgLength
      ? [{ field: `${field}[${String(index)}]`, rule: 'tooLong' as const }]
      : [],
  );
}

/**
 * Every rule a list of custom profiles breaks, field by field — empty when it can be saved
 * (plan 12, B-14, S-113).
 *
 * Pure: whether a path is an executable is asked of the disk by the caller, once per path, and handed
 * in as `states` — a path the caller did not probe counts as missing.
 *
 * @param settings what the user asks to save
 * @param builtIn the account's shell and the detected ones, whose names a custom one may not take
 * @param states what the disk said about each custom path
 */
export function shellProfileViolations(
  settings: TerminalSettings,
  builtIn: readonly ShellProfile[],
  states: ReadonlyMap<string, ExecutableState>,
): readonly ShellProfileViolation[] {
  if (settings.custom.length > SHELL_PROFILE_LIMITS.maxCustom) {
    return [{ field: 'custom', rule: 'tooMany' }];
  }

  const used = new Set(builtIn.map((profile) => profile.name));
  const violations: ShellProfileViolation[] = [];

  settings.custom.forEach((profile, index) => {
    const at = `custom[${String(index)}]`;
    violations.push(
      ...nameViolations(`${at}.name`, profile.name, used),
      ...pathViolations(`${at}.path`, profile.path, states),
      ...argsViolations(`${at}.args`, profile.args),
    );
    used.add(profile.name);
  });

  if (settings.defaultProfile !== null && !used.has(settings.defaultProfile)) {
    violations.push({ field: 'defaultProfile', rule: 'unknown' });
  }

  return violations;
}
