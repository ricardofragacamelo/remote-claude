/**
 * What a session has approved in advance, beyond its owner's rules (plan 32, B-27): who answers what
 * the rules do not — a person, or nobody — and, for a session a workflow opened with the `auto`
 * profile, the calls it may run without asking. Fixed when the session opens: a later version of
 * the workflow never changes a session that already runs (S-243).
 *
 * Generic to the `permission` module — "what this session already has approved" —, written by
 * whoever opens the session; it never learns of workflows.
 */
export interface SessionApproval {
  /**
   * `human`: what no rule answers is asked, as in every session; `rulesOnly`: what no rule answers
   * is refused at once, and nobody is asked (D-26).
   */
  readonly policy: 'human' | 'rulesOnly';
  /** The calls approved in advance, by canonical kind and scope (D-23) — empty for nearly every session. */
  readonly allow: readonly SessionAllowItem[];
}

/** One call a session approves in advance: a canonical kind, and its scope. */
export interface SessionAllowItem {
  readonly kind: string;
  /** For the file kinds: the folder, inside the session's workspace, the paths must be under. */
  readonly under: string | null;
  /** For `shell`: the glob every command of the line must match. */
  readonly command: string | null;
}

/** What every session a person opens has: nothing approved in advance, and a person to ask. */
export const ASK_A_PERSON: SessionApproval = { policy: 'human', allow: [] };
