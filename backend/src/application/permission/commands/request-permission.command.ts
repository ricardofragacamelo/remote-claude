import type { UserId } from '@domain/auth';
import type { PermissionMode, SessionApproval, SessionId, SessionStarter } from '@domain/session';
import type { CanonicalTool } from '@domain/engine';

/** One invocation the engine is holding its loop open for. */
export interface RequestPermissionCommand {
  /** The engine's key for the question. Idempotency is by this, never by `toolUseId`. */
  readonly requestId: string;

  readonly sessionId: SessionId;

  /** The owner of the session — who the question is for, and whose rules may answer it. */
  readonly userId: UserId;

  /** The workspace root the session runs in — what a `project` rule is granted for. */
  readonly projectPath: string | null;

  /** The mode the session is in **now**. In `plan`, no `allow` rule answers (D-11). */
  readonly permissionMode: PermissionMode;

  readonly toolUseId: string | null;
  readonly toolName: string;
  readonly input: Readonly<Record<string, unknown>>;

  /**
   * The call as the core reads it (plan 28, B-16). The name and the input above go to the rules
   * and to the trail alone.
   */
  readonly tool: CanonicalTool;

  /**
   * What the session approved in advance when it opened (plan 32, B-27) — a person to ask, and
   * nothing approved, when absent.
   */
  readonly approval?: SessionApproval;

  /**
   * Who opened the session (plan 34, B-23): a run's request does not run out at the person's
   * timeout — the run parks it after its `holdFor`, and waits for the answer.
   */
  readonly startedBy?: SessionStarter;
}
