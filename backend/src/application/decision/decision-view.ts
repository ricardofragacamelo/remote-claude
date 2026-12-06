import type { Decision, DecisionChannel, DecisionSnapshot } from '@domain/decision';
import type { PendingPermission } from './ports/pending-permissions.port';

/** The prefix of the id of a projected decision: `permission:<requestId>` (D-02). */
export const PROJECTED_PREFIX = 'permission:';

/**
 * One decision as every screen reads it — opened, or a pending permission request projected into the
 * same shape (plan 31, D-02). The contract's `Decision`, with dates still dates: what the entity keeps,
 * minus what only the box needs (the key, the instant it closed, the reminders sent), plus what only a
 * projected one has.
 */
export type DecisionView = Omit<
  DecisionSnapshot,
  'userId' | 'idempotencyKey' | 'closedAt' | 'remindersSent'
> & {
  readonly userId: string;
  /** The live session of a projected one; `null` on an opened one. */
  readonly session: string | null;
  readonly permissionRequestId: string | null;
  /** The `permission.requested` payload of a projected one, word for word. */
  readonly request: Readonly<Record<string, unknown>> | null;
};

/**
 * An opened decision, as the screens read it. What only the box needs rides along unread: the edges
 * map the view field by field, so none of it reaches a client.
 */
export function viewOf(decision: Decision): DecisionView {
  const state = decision.snapshot();

  return {
    ...state,
    userId: state.userId.value,
    session: null,
    permissionRequestId: null,
    request: null,
  };
}

/** How a projected request ended, when it did. */
export interface ProjectedEnd {
  readonly status: 'answered' | 'superseded';
  readonly at: Date;
  readonly from: DecisionChannel | null;
  readonly deviceId: string | null;
}

/**
 * A pending permission request as a decision of the box (D-02): its id derived from the request, its
 * source from what it asks (a question, a plan, leave to run a tool), its card the request's own.
 * Nothing of the tool's name or input beyond the payload the session already sends (rule 12).
 */
export function projectedView(
  pending: PendingPermission,
  end: ProjectedEnd | null = null,
): DecisionView {
  return {
    id: `${PROJECTED_PREFIX}${pending.requestId}`,
    userId: pending.userId,
    source: pending.kind,
    sourceRef: null,
    title: '',
    context: null,
    questions: [],
    evidence: [
      { kind: 'session', ref: pending.sessionId },
      ...(pending.folder === null ? [] : [{ kind: 'folder', ref: pending.folder }]),
    ],
    blocks: 'session',
    deadline: pending.expiresAt,
    onDeadline: null,
    ...endOf(end),
    answer: [],
    seenAt: null,
    createdAt: pending.requestedAt,
    session: pending.sessionId,
    permissionRequestId: pending.requestId,
    request: pending.payload,
  };
}

/** The fields of a projected decision that say how it ended — all empty while it waits. */
function endOf(
  end: ProjectedEnd | null,
): Pick<
  DecisionView,
  'status' | 'answeredBy' | 'answeredFrom' | 'answeredByDeviceId' | 'answeredAt' | 'closedReason'
> {
  if (end?.status === 'answered') {
    return {
      status: 'answered',
      answeredBy: 'user',
      answeredFrom: end.from,
      answeredByDeviceId: end.deviceId,
      answeredAt: end.at,
      closedReason: null,
    };
  }

  return {
    status: end === null ? 'open' : 'superseded',
    answeredBy: null,
    answeredFrom: null,
    answeredByDeviceId: null,
    answeredAt: null,
    closedReason: end === null ? null : 'requestEnded',
  };
}

/** The request id of a projected decision's id, or `null` when the id is an opened decision's. */
export function projectedRequestId(decisionId: string): string | null {
  return decisionId.startsWith(PROJECTED_PREFIX) ? decisionId.slice(PROJECTED_PREFIX.length) : null;
}
