import type { SessionAgent } from '@domain/workflow';
/**
 * How much autonomy a session of a step gets (plan 32, D-08, D-24) — said by whoever writes the
 * workflow, never defaulted.
 */
export const PERMISSION_PROFILES = [
  'ask-human',
  'rules-then-human',
  'rules-only',
  'read-only',
  'auto',
] as const;

export type PermissionProfile = (typeof PERMISSION_PROFILES)[number];

/** A call the `auto` profile approves in advance: a canonical kind, and its scope (D-23). */
export interface WorkflowAllowItem {
  readonly kind: string;
  readonly under: string | null;
  readonly command: string | null;
}

/** A session a step opens (plan 32, B-26). */
export interface WorkflowSessionOpening {
  readonly userId: string;
  /** The run that opens it — its origin, what its facts name (B-16). */
  readonly runId: string;
  readonly item: number | null;
  readonly depth: number;
  readonly workspace: string;
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
  readonly permissions: PermissionProfile;
  /** Only with `auto`: frozen at the opening (S-243). */
  readonly allow: readonly WorkflowAllowItem[];
  /** The JSON Schema of the step's output (D-25), or `null`. */
  readonly outputSchema: Readonly<Record<string, unknown>> | null;
  /**
   * The conversation it continues — a `resumeConversation`, or the step's `resume` — or `null`. Its
   * engine is `null` when the step names only the id: the session's engine, then.
   */
  readonly resume: { readonly engine: string | null; readonly id: string } | null;
}

/** The session a step opened. */
export interface OpenedWorkflowSession {
  readonly sessionId: string;
  readonly conversation: { readonly engine: string; readonly id: string } | null;
  /** The engine, the model and the effort it opened with — the defaults resolved (plan 42, D-16). */
  readonly agent?: SessionAgent;
}

/** The installation has no free slot for a session: the step waits for one (S-132). */
/** The conversation a parked step would reopen is not there any more (plan 34, S-159). */
export class WorkflowSessionGoneError extends Error {
  constructor() {
    super('the conversation to reopen is gone');
    this.name = 'WorkflowSessionGoneError';
  }
}

export class WorkflowSessionNoCapacityError extends Error {
  constructor() {
    super('the installation has no free slot for a session');
    this.name = 'WorkflowSessionNoCapacityError';
  }
}

/**
 * The sessions a run opens and drives (plan 32, B-26) — through the `session` module's own use cases,
 * which `workflow` never imports ([backend/03 §Fronteiras]).
 */
export interface WorkflowSessions {
  /**
   * Opens a session for the step, with the origin of the run and the policy of its profile — and
   * nothing more: the prompt goes by {@link prompt}.
   *
   * @throws {WorkflowSessionNoCapacityError} no slot is free
   * @throws whatever the engine or the session refused with — the step fails with it
   */
  open(opening: WorkflowSessionOpening): Promise<OpenedWorkflowSession>;

  /** Queues [text] in [sessionId] — into the queue when a turn runs. @throws when it is not live */
  prompt(sessionId: string, userId: string, text: string): Promise<void>;

  interrupt(sessionId: string, userId: string): Promise<void>;

  close(sessionId: string, userId: string): Promise<void>;

  /** Whether the session is live — one of the user's. */
  isLive(sessionId: string, userId: string): boolean;

  /** The sessions this installation could still open now — what the preflight warns of (S-125). */
  freeSlots(): number;

  /** Whether a conversation of [engine] — the default one, `null` — can be opened again (D-02). */
  canResume(engine: string | null): boolean;

  /**
   * A rule of [sessionId] alone that lets the call [pattern] names run — the tool a person approved
   * after its session parked, asked again by the reopened one (plan 34, D-01).
   */
  allowAgain(sessionId: string, userId: string, pattern: string, requestId: string): void;
}
