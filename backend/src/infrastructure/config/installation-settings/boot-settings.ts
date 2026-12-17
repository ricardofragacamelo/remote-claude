import type { SettingDefinition } from '@domain/installation-settings';

import { ConfigurationError } from '@remote-claude/config';

/** Why the boot set a stored value aside. */
export type BootRejection = 'invalid' | 'fileOnly';

/** Every source of the configuration of this boot, and what the boot made of the table. */
export interface BootSettings {
  /** What the environment of the process says, for every variable of the catalogue. */
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly commandLine: Readonly<Record<string, string>>;
  /** `--env-only`: the table was read and left out. */
  readonly tableIgnored: boolean;
  /** The stored values the boot used. */
  readonly accepted: Readonly<Record<string, string>>;
  /** The stored values the boot set aside, and why. */
  readonly rejected: ReadonlyMap<string, BootRejection>;
  /** Every variable unknown to the catalogue the table still holds — ignored, and logged. */
  readonly unknown: readonly string[];
}

/** The validator of the boot: the problems of a configuration, empty when it is valid. */
export type ConfigurationValidator = (
  raw: Readonly<Record<string, string | undefined>>,
) => string[];

const PROBLEM_KEY = /^([A-Z][A-Z0-9_]*)[.:]/;
// The validator lowercases its messages (`parseEnvironment`): the variable compared is read back
// in either case and named as the environment names it.
const RELATED_KEY = /greater than ([a-z][a-z0-9_]*)/i;

/** The variables a problem of the validator names: the one it is about, and the one it compares. */
export function keysOfProblem(problem: string): string[] {
  return [PROBLEM_KEY.exec(problem)?.[1], RELATED_KEY.exec(problem)?.[1]?.toUpperCase()].filter(
    (key): key is string => key !== undefined,
  );
}

/** The environment with the stored values on it, and the command line on both. */
export function layered(
  environment: Readonly<Record<string, string | undefined>>,
  stored: Readonly<Record<string, string>>,
  commandLine: Readonly<Record<string, string>>,
): Record<string, string | undefined> {
  return { ...environment, ...stored, ...commandLine };
}

/**
 * What the boot uses of the table (ADR-033): nothing with `--env-only`; otherwise every row of a
 * variable the screen may change, minus those the validator refuses — set aside one by one, so a
 * row that stopped being valid never stops the backend. A problem no stored value is in comes from
 * the environment or the command line, and stops the boot as it always did.
 *
 * @throws {ConfigurationError} the environment or the command line are themselves invalid
 */
export function resolveBootSettings(input: {
  readonly catalog: readonly SettingDefinition[];
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly commandLine: Readonly<Record<string, string>>;
  readonly stored: Readonly<Record<string, string>>;
  readonly envOnly: boolean;
  readonly validate: ConfigurationValidator;
}): BootSettings {
  const byKey = new Map(input.catalog.map((definition) => [definition.key, definition]));
  const rejected = new Map<string, BootRejection>();
  const unknown = Object.keys(input.stored).filter((key) => !byKey.has(key));
  const accepted: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.stored)) {
    const definition = byKey.get(key);
    if (definition?.fileReason != null) {
      rejected.set(key, 'fileOnly');
    } else if (definition !== undefined && !input.envOnly) {
      accepted[key] = value;
    }
  }

  for (;;) {
    const problems = input.validate(layered(input.environment, accepted, input.commandLine));
    const implicated = problems
      .flatMap(keysOfProblem)
      .filter((key) => key in accepted && !(key in input.commandLine));
    if (problems.length === 0) {
      break;
    }
    if (implicated.length === 0) {
      throw new ConfigurationError(problems);
    }
    for (const key of implicated) {
      delete accepted[key];
      rejected.set(key, 'invalid');
    }
  }

  return {
    environment: input.environment,
    commandLine: input.commandLine,
    tableIgnored: input.envOnly,
    accepted,
    rejected,
    unknown,
  };
}
