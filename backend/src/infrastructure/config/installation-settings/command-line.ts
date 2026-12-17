import { ConfigurationError } from '@remote-claude/config';

/** What the backend's command line says of the configuration (ADR-033). */
export interface SettingsArguments {
  /** `--set KEY=VALUE`, the last one of each variable: wins over every other source. */
  readonly set: Readonly<Record<string, string>>;
  /** `--env-only`: what the screen stored is read, never used. */
  readonly envOnly: boolean;
}

const SET = '--set';
const ENV_ONLY = '--env-only';
const ASSIGNMENT = /^([A-Z][A-Z0-9_]*)=([\s\S]*)$/;

/** The text of each `--set`, in order: `--set KEY=VALUE` and `--set=KEY=VALUE`. */
function assignmentsOf(argv: readonly string[]): string[] {
  const found: string[] = [];
  argv.forEach((argument, index) => {
    if (argument === SET) {
      found.push(argv[index + 1] ?? '');
    } else if (argument.startsWith(`${SET}=`)) {
      found.push(argument.slice(SET.length + 1));
    }
  });
  return found;
}

/**
 * Reads `--set` and `--env-only` out of the command line; every other argument is somebody else's.
 *
 * A `--set` with no `=`, or of a variable no catalogue knows, stops the boot — the command line is
 * typed on purpose, and a typo there must not pass for a value. Whether the value is valid is the
 * validator's call, with the rest of the configuration.
 *
 * @throws {ConfigurationError} listing every malformed or unknown `--set` at once
 */
export function settingsArgumentsOf(
  argv: readonly string[],
  known: (key: string) => boolean,
): SettingsArguments {
  const set: Record<string, string> = {};
  const problems: string[] = [];
  for (const assignment of assignmentsOf(argv)) {
    const [, key, value] = ASSIGNMENT.exec(assignment) ?? [];
    if (key === undefined || value === undefined) {
      problems.push(`--set ${assignment}: expected KEY=VALUE`);
    } else if (!known(key)) {
      problems.push(`--set ${key}: no variable of the environment is called that`);
    } else {
      set[key] = value;
    }
  }
  if (problems.length > 0) {
    throw new ConfigurationError(problems);
  }
  return { set, envOnly: argv.includes(ENV_ONLY) };
}
