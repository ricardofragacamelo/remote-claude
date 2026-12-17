import type {
  SettingDefinition,
  StoredSetting,
} from '../value-objects/setting-definition.value-object';
import { NOTHING_STORED } from '../value-objects/setting-definition.value-object';

/**
 * Where the value in force comes from, highest first (ADR-033): the backend's command line, the
 * table the screen writes, the environment, the code's default.
 */
export type SettingSource = 'commandLine' | 'database' | 'environment' | 'default';

/** What keeps a stored value from being the one in force. */
export type SettingShadow = 'commandLine' | 'envOnly';

/** What is known of one variable, before anything is hidden. */
export interface SettingFacts {
  readonly definition: SettingDefinition;
  /** What `--set` gave it on the command line; `undefined` when nothing did. */
  readonly commandLine: string | undefined;
  /** What the environment of the process says; `undefined` when it says nothing. */
  readonly environment: string | undefined;
  /** What the table holds, if anything. */
  readonly stored: StoredSetting | null;
  /** The backend was started with `--env-only`: the table is read, never used. */
  readonly tableIgnored: boolean;
  /** The value the backend works with now; `undefined` when the code default applies. */
  readonly inEffect: string | undefined;
  /** Why the stored value was refused at boot, if it was. */
  readonly rejectedAtBoot: string | null;
}

/** One variable as the screen shows it — a secret already reduced to whether it is set. */
export interface SettingState {
  readonly definition: SettingDefinition;
  readonly commandLineValue: string | null;
  readonly environmentValue: string | null;
  readonly storedValue: string | null;
  readonly effectiveValue: string | null;
  /** For a secret: whether the value in force is not empty. `null` for any other variable. */
  readonly secretSet: boolean | null;
  readonly source: SettingSource;
  /** A stored value the command line or `--env-only` keeps out of force. */
  readonly shadowedBy: SettingShadow | null;
  /** The stored value would be used, differs from the one in force, and waits for a restart. */
  readonly pending: boolean;
  readonly rejectedAtBoot: string | null;
  readonly revision: string;
  readonly updatedAt: Date | null;
  readonly updatedBy: string | null;
}

/** What keeps the stored value out of force, if anything does. */
export function shadowOf(
  facts: Pick<SettingFacts, 'commandLine' | 'stored' | 'tableIgnored'>,
): SettingShadow | null {
  if (facts.stored === null) {
    return null;
  }
  if (facts.commandLine !== undefined) {
    return 'commandLine';
  }
  return facts.tableIgnored ? 'envOnly' : null;
}

type Precedence = Pick<
  SettingFacts,
  'commandLine' | 'environment' | 'stored' | 'tableIgnored' | 'rejectedAtBoot'
>;

/** The stored value, when the precedence may use it: not ignored, not refused at boot. */
function usableStored(facts: Precedence): string | undefined {
  return facts.tableIgnored || facts.rejectedAtBoot !== null ? undefined : facts.stored?.value;
}

/** Where the value the precedence picks comes from. A stored `""` is a value, not its absence. */
export function sourceOf(facts: Precedence): SettingSource {
  if (facts.commandLine !== undefined) {
    return 'commandLine';
  }
  if (usableStored(facts) !== undefined) {
    return 'database';
  }
  return facts.environment === undefined ? 'default' : 'environment';
}

/** The value the precedence picks, as text; `undefined` when the code default applies. */
export function chosenValueOf(facts: Precedence): string | undefined {
  return facts.commandLine ?? usableStored(facts) ?? facts.environment;
}

/**
 * A `restart` waits while the precedence picks another value than the one in force — a row restored
 * after the boot that used it included: the value in use stays the stored one until the next boot
 * (S-48).
 */
function pendingOf(facts: SettingFacts, shadowedBy: SettingShadow | null): boolean {
  return (
    facts.definition.apply === 'restart' &&
    shadowedBy === null &&
    chosenValueOf(facts) !== facts.inEffect
  );
}

/** The values of a variable as the screen may see them: none of a secret's. */
function valuesOf(facts: SettingFacts) {
  const secret = facts.definition.secret;
  const visible = (value: string | undefined): string | null => (secret ? null : (value ?? null));
  return {
    commandLineValue: visible(facts.commandLine),
    environmentValue: visible(facts.environment),
    storedValue: visible(facts.stored?.value),
    effectiveValue: visible(facts.inEffect),
    secretSet: secret ? (facts.inEffect ?? '') !== '' : null,
  };
}

/**
 * The state of a variable for the screen: a secret never carries its value (ADR-033), and a
 * `restart` waits while the precedence picks another value than the one in force.
 */
export function stateOf(facts: SettingFacts): SettingState {
  const { stored } = facts;
  const shadowedBy = shadowOf(facts);
  return {
    definition: facts.definition,
    ...valuesOf(facts),
    source: sourceOf(facts),
    shadowedBy,
    pending: pendingOf(facts, shadowedBy),
    rejectedAtBoot: facts.rejectedAtBoot,
    revision: stored?.revision ?? NOTHING_STORED,
    updatedAt: stored?.updatedAt ?? null,
    updatedBy: stored?.updatedBy ?? null,
  };
}
