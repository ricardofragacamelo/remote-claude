import { answererPayload, answersPayload, recommendationPayload } from '@application/permission';
import type { PermissionRequest, PermissionResolution } from '@domain/permission';
import type { permissionRequests } from '@infra/database/schema';

type PermissionRequestInsert = typeof permissionRequests.$inferInsert;

/** The columns only a settled request fills. */
type SettlementColumns = Pick<
  PermissionRequestInsert,
  | 'decision'
  | 'reason'
  | 'scope'
  | 'resolvedBy'
  | 'resolvedFrom'
  | 'auto'
  | 'ruleId'
  | 'via'
  | 'answers'
  | 'answeredBy'
  | 'resolvedAt'
>;

/** A request still waiting on its answer: the settlement is written as nothing at all. */
const UNSETTLED: SettlementColumns = {
  decision: null,
  reason: null,
  scope: null,
  resolvedBy: null,
  resolvedFrom: null,
  auto: null,
  ruleId: null,
  via: null,
  answers: null,
  answeredBy: null,
  resolvedAt: null,
};

/**
 * The row a request should be written as, in whichever of its two states it is in.
 *
 * One function and not two, because the two writes differ by exactly the settlement: restating the
 * other twelve columns for the update is how an `open` row and a `settle` row come to disagree
 * about the same request.
 */
export function toRow(request: PermissionRequest, now: Date): PermissionRequestInsert {
  return {
    id: request.id,
    userId: request.userId.value,
    sessionId: request.sessionId.value,
    toolUseId: request.toolUseId,
    toolName: request.toolName,
    // The kind the engine's adapter read the call as, beside the engine's name (plan 28, B-33).
    toolKind: request.tool.kind,
    // The exact input, whole. Truncation belongs to the log, never to the record.
    input: request.input,
    riskHint: request.riskHint,
    status: request.status,
    ...settlementOf(request.resolution),
    // A workflow answering it, what it recommended and why it came back (plan 35, B-08).
    handledBy: request.handledBy === null ? null : answererPayload(request.handledBy),
    recommendation:
      request.recommendation === null ? null : recommendationPayload(request.recommendation),
    handedOverReason: request.handedOverReason,
    extensionsUsed: request.extensionsUsed,
    requestedAt: request.requestedAt,
    expiresAt: request.expiresAt,
    updatedAt: now,
  };
}

/** The settlement's columns, or {@link UNSETTLED} while there is none. */
function settlementOf(resolution: PermissionResolution | null): SettlementColumns {
  if (resolution === null) {
    return UNSETTLED;
  }

  return {
    decision: resolution.decision,
    reason: resolution.reason,
    scope: resolution.scope,
    resolvedBy: resolution.resolvedBy?.value ?? null,
    resolvedFrom: resolution.resolvedFrom,
    auto: resolution.auto,
    ruleId: resolution.ruleId ?? null,
    via: resolution.via ?? null,
    // As the contract carries them — what the history of a session hands a screen as it is.
    answers: resolution.answers === undefined ? null : answersPayload(resolution.answers),
    answeredBy: resolution.answeredBy === undefined ? null : answererPayload(resolution.answeredBy),
    resolvedAt: resolution.at,
  };
}
