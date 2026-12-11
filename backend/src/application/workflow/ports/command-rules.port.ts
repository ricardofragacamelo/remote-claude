/** What the rules say of a command of a verification (plan 34, B-11). */
export interface CommandVerdict {
  /** `allow` only from a rule a person granted; nothing of a mode counts (S-55). */
  readonly outcome: 'allow' | 'deny' | 'ask';
  /** The rule that answered, when one did. */
  readonly ruleId: string | null;
  /** The parts of a compound line no rule lets run — what a decision asks about (S-53). */
  readonly uncovered: readonly string[];
}

/**
 * What a decision answered lets: [commands] run in [folder], in the name of [userId] — until
 * [expiresAt] (during the run) or for the default life of a rule (always in this project).
 */
export interface CommandGrant {
  readonly userId: string;
  readonly commands: readonly string[];
  readonly folder: string;
  readonly expiresAt: Date | null;
}

/** A rule a person grants from the error of a run — the draft the card filled, edited or not. */
export interface RuleGrant {
  readonly userId: string;
  readonly pattern: string;
  readonly scope: 'project' | 'always';
  readonly folder: string | null;
}

/** What a run asks of the rules of plan 15: the same question an agent's shell call asks. */
export interface CommandRules {
  /** [engine] `null` is the default engine of the installation. */
  evaluate(
    userId: string,
    engine: string | null,
    command: string,
    folder: string,
  ): Promise<CommandVerdict>;
  /** @returns the ids of the rules granted */
  grant(grant: CommandGrant): Promise<readonly string[]>;
  /**
   * A rule a person granted from a refusal (plan 34, `grantRuleAndRetry`): the pattern in the
   * canonical grammar, for the project of the run or always.
   */
  grantRule(rule: RuleGrant): Promise<string>;
  /** Takes back the rules granted for a run once it ended (S-51). */
  revoke(userId: string, ruleIds: readonly string[]): Promise<void>;
}

export const COMMAND_RULES = Symbol('CommandRules');
