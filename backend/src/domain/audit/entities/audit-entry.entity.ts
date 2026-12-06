import type { UserId } from '@domain/auth';
import type { ToolKind } from '@domain/engine';
import type { PermissionOrigin, PermissionScope } from '@domain/permission';
import type { SessionId } from '@domain/session';
import { ToolInput } from '../value-objects/tool-input.value-object';

/**
 * What the system did about an invocation. `recorded` is the trail of the hook, before any vote;
 * `concluded` is how the invocation ended, written after the tool ran (plan 14, D-01).
 */
export const AUDIT_DECISIONS = ['recorded', 'allowed', 'denied', 'concluded'] as const;

export type AuditDecision = (typeof AUDIT_DECISIONS)[number];

/**
 * The lines `GET /audit-entries` has always answered with — every decision but `concluded`, which that
 * route never shows, so whoever already calls it reads exactly what it read before (plan 14, S-70).
 */
export const AUDIT_TRAIL_DECISIONS = ['recorded', 'allowed', 'denied'] as const;

/** Whether `value` is a decision this build knows. Used where a row or a query is read. */
export function isAuditDecision(value: string): value is AuditDecision {
  return (AUDIT_DECISIONS as readonly string[]).includes(value);
}

/** How an invocation ended, as the engine's adapter reported it (plan 14, D-01, D-16). */
export const TOOL_OUTCOME_STATUSES = ['succeeded', 'failed', 'interrupted', 'refused'] as const;

export type ToolOutcomeStatus = (typeof TOOL_OUTCOME_STATUSES)[number];

/**
 * The outcome of an invocation — never its output. The status, how long it ran and the exit code,
 * each `null` when the engine did not say: a number nobody measured is never made up (S-09, S-17).
 */
export interface ToolOutcome {
  readonly status: ToolOutcomeStatus;
  readonly durationMs: number | null;
  readonly exitCode: number | null;
}

/**
 * Where an invocation was born (plan 14, D-04): the folder, the conversation and the turn. Written
 * with the line, never joined at read time — a session resumed in place writes no row anywhere else.
 * Every field `null` on a line written before the trail kept it.
 */
export interface AuditLink {
  readonly workspacePath: string | null;
  readonly engine: string | null;
  readonly conversationId: string | null;
  readonly promptId: string | null;
}

/** A line that knows nothing of where it was born — every one written before plan 14. */
export const NO_LINK: AuditLink = {
  workspacePath: null,
  engine: null,
  conversationId: null,
  promptId: null,
};

/** Where a request came from, as far as the backend can honestly tell. */
export interface AuditOrigin {
  /** The approved device, when the action came through one. */
  readonly deviceId: string | null;

  /** The address the connection came from. */
  readonly ip: string | null;
}

/**
 * What a decision was, carried by the entry that records it.
 *
 * Written with the entry rather than looked up when the trail is read: the question "who
 * authorised this command?" is answered by the trail alone, and never by a table of another module
 * that is rewritten as a request moves on ([D-15](../../../../../docs/plans/03-rules-and-audit/decisions.md)).
 *
 * Only an `allowed` or `denied` entry has one. The hook's `recorded` entry fires before anybody has
 * voted, and a verdict on it would be the trail claiming a decision that has not been taken.
 */
export interface AuditVerdict {
  /** The permission request the decision settled. */
  readonly requestId: string;

  /** The server decided, with nobody answering — a rule, or the deadline. */
  readonly auto: boolean;

  /** The rule that answered, when one did. Only ever on an automatic decision. */
  readonly ruleId: string | null;

  /** How far the answer reaches. */
  readonly scope: PermissionScope;

  /** Who answered. `null` on the refusal nobody made. */
  readonly resolvedBy: UserId | null;

  /** Where the answer came from. `null` when nobody answered. */
  readonly resolvedFrom: PermissionOrigin | null;

  /**
   * The device the answer came from — the approved phone whose socket answered (plan 17, D-08).
   * `null` or absent when the browser answered, when nobody did, and on every entry written before
   * the trail recorded it: an old entry is attributed to no device, never guessed at (R-08).
   */
  readonly resolvedByDeviceId?: string | null;
}

/** What writing an entry needs to know. */
export interface AuditEntryDraft {
  readonly id: string;
  readonly userId: UserId;
  readonly sessionId: SessionId;
  readonly toolUseId: string | null;
  readonly toolName: string;

  /**
   * The canonical kind of the call, as the engine's adapter read it — beside the engine's name of
   * the tool, which stays. Absent or `null` on an entry written before the trail kept it, until the
   * data step at boot gives it one (plan 28, B-33).
   */
  readonly toolKind?: ToolKind | null;
  readonly input: Readonly<Record<string, unknown>>;
  readonly decision: AuditDecision;
  readonly origin: AuditOrigin;
  readonly at: Date;

  /** What was decided, on a decision entry. Absent means none — which is what `recorded` is. */
  readonly verdict?: AuditVerdict | null;

  /** How the invocation ended — on the `concluded` line, and only there (D-01). */
  readonly outcome?: ToolOutcome | null;

  /** Where the invocation was born (D-04). Absent means not known. */
  readonly link?: AuditLink | null;

  /**
   * On a `recorded` line written since outcomes exist: an outcome is expected (D-05). Absent or
   * `false` everywhere else — the column stays null.
   */
  readonly tracksOutcome?: boolean;
}

/**
 * The persisted shape, as the mapper on either side of the repository sees it.
 *
 * Derived from the draft rather than written out again: the two differ in two fields — the input
 * has been captured, and the verdict is always stated, `null` when there is none — and restating
 * the other eight is how they come to disagree.
 */
export type AuditEntrySnapshot = Omit<
  AuditEntryDraft,
  'input' | 'verdict' | 'toolKind' | 'outcome' | 'link' | 'tracksOutcome'
> & {
  readonly input: ToolInput;
  readonly verdict: AuditVerdict | null;
  readonly toolKind: ToolKind | null;
  readonly outcome: ToolOutcome | null;
  readonly link: AuditLink;
  readonly tracksOutcome: boolean;
};

/**
 * One invocation of a tool, for ever.
 *
 * `who`, `what`, `when`, `where` and the exact input — the five things the question "who
 * authorised this command?" needs answered, on a system that runs `Bash` on somebody's machine.
 *
 * **There is no setter and no mutator.** Not as a convention: the class has no method that changes
 * anything, the repository exposes no operation but write and read, and the table itself aborts
 * `UPDATE` through a trigger. A trail the system can rewrite is not a trail, and the three layers
 * say so independently — see docs/architecture/backend/05-persistence.md#a-trilha-de-auditoria.
 */
export class AuditEntry {
  private constructor(
    readonly id: string,
    readonly userId: UserId,
    readonly sessionId: SessionId,
    readonly toolUseId: string | null,
    readonly toolName: string,
    readonly toolKind: ToolKind | null,
    readonly input: ToolInput,
    readonly decision: AuditDecision,
    readonly origin: AuditOrigin,
    readonly at: Date,
    readonly verdict: AuditVerdict | null,
    readonly outcome: ToolOutcome | null,
    readonly link: AuditLink,
    readonly tracksOutcome: boolean,
  ) {}

  /**
   * An invocation, as the `PreToolUse` hook saw it — or a decision, or an outcome of it.
   *
   * @throws {Error} when the draft breaks a rule of the line: an outcome off the `concluded` line,
   *   a `concluded` line without one, with a verdict or with an input — the same rules the CHECKs of
   *   the table repeat (S-20)
   */
  static record(draft: AuditEntryDraft): AuditEntry {
    assertCoherent(draft);

    return new AuditEntry(
      draft.id,
      draft.userId,
      draft.sessionId,
      draft.toolUseId,
      draft.toolName,
      draft.toolKind ?? null,
      ToolInput.capture(draft.input),
      draft.decision,
      { deviceId: draft.origin.deviceId, ip: draft.origin.ip },
      draft.at,
      draft.verdict ?? null,
      draft.outcome ?? null,
      draft.link ?? NO_LINK,
      draft.decision === 'recorded' && draft.tracksOutcome === true,
    );
  }

  /** Rehydrates an entry the repository read back. */
  static restore(snapshot: AuditEntrySnapshot): AuditEntry {
    return new AuditEntry(
      snapshot.id,
      snapshot.userId,
      snapshot.sessionId,
      snapshot.toolUseId,
      snapshot.toolName,
      snapshot.toolKind,
      snapshot.input,
      snapshot.decision,
      snapshot.origin,
      snapshot.at,
      snapshot.verdict,
      snapshot.outcome,
      snapshot.link,
      snapshot.tracksOutcome,
    );
  }

  snapshot(): AuditEntrySnapshot {
    return {
      id: this.id,
      userId: this.userId,
      sessionId: this.sessionId,
      toolUseId: this.toolUseId,
      toolName: this.toolName,
      toolKind: this.toolKind,
      input: this.input,
      decision: this.decision,
      origin: this.origin,
      at: this.at,
      verdict: this.verdict,
      outcome: this.outcome,
      link: this.link,
      tracksOutcome: this.tracksOutcome,
    };
  }
}

/** The rules of a line, checked before it exists — the domain says them before the database does. */
function assertCoherent(draft: AuditEntryDraft): void {
  const concluded = draft.decision === 'concluded';
  const hasOutcome = draft.outcome != null;

  if (concluded !== hasOutcome) {
    throw new Error(
      concluded
        ? 'a concluded line carries an outcome'
        : 'only the concluded line carries an outcome',
    );
  }

  if (concluded && (draft.verdict != null || Object.keys(draft.input).length > 0)) {
    throw new Error('a concluded line carries neither a verdict nor an input');
  }
}
