import { AuditEntry, ToolInput } from '@domain/audit';
import type { AuditDecision, AuditVerdict } from '@domain/audit';
import { UserId } from '@domain/auth';
import type { PermissionOrigin, PermissionScope } from '@domain/permission';
import { SessionId } from '@domain/session';
import type { auditEntries } from '@infra/database/schema';

type AuditRow = typeof auditEntries.$inferSelect;
type AuditInsert = typeof auditEntries.$inferInsert;

/** Translation between the table and the entity. The two change for different reasons. */
export function toEntity(row: AuditRow): AuditEntry {
  return AuditEntry.restore({
    id: row.id,
    userId: UserId.create(row.userId),
    sessionId: SessionId.create(row.sessionId),
    toolUseId: row.toolUseId,
    toolName: row.toolName,
    toolKind: row.toolKind,
    input: ToolInput.restore(JSON.stringify(row.input)),
    decision: row.decision as AuditDecision,
    origin: { deviceId: row.deviceId, ip: row.ip },
    at: row.at,
    verdict: verdictOf(row),
  });
}

/**
 * The verdict a row carries, or `null`.
 *
 * `null` on every `recorded` row — the hook decides nothing — and also on a decision row written
 * before the verdict had columns to go in. Those are read as they are, without a verdict, rather
 * than given one reconstructed from somewhere else: an entry of the trail says what it said.
 */
function verdictOf(row: AuditRow): AuditVerdict | null {
  if (row.requestId === null) {
    return null;
  }

  return {
    requestId: row.requestId,
    auto: row.auto === true,
    ruleId: row.ruleId,
    scope: row.scope as PermissionScope,
    resolvedBy: row.resolvedBy === null ? null : UserId.create(row.resolvedBy),
    resolvedFrom: row.resolvedFrom as PermissionOrigin | null,
    resolvedByDeviceId: row.resolvedByDeviceId,
  };
}

/**
 * The row an entry should be written as.
 *
 * There is no `toUpdate` here, and there never will be: the table's trigger aborts `UPDATE`, so
 * such a function would produce SQL that cannot run.
 *
 * @param traceId the trace in scope at the write, which the repository reads from the context —
 *   the entity does not carry one, because the domain does not know what a trace is
 */
export function toRow(entry: AuditEntry, traceId: string | null): AuditInsert {
  const snapshot = entry.snapshot();

  return {
    id: snapshot.id,
    userId: snapshot.userId.value,
    sessionId: snapshot.sessionId.value,
    toolUseId: snapshot.toolUseId,
    toolName: snapshot.toolName,
    toolKind: snapshot.toolKind,
    // The exact input, whole. Truncation belongs to the log, never to the trail.
    input: snapshot.input.value,
    decision: snapshot.decision,
    deviceId: snapshot.origin.deviceId,
    ip: snapshot.origin.ip,
    traceId,
    ...verdictColumns(snapshot.verdict),
    at: snapshot.at,
  };
}

/** The columns only a decision entry fills. */
type VerdictColumns = Pick<
  AuditInsert,
  'requestId' | 'auto' | 'ruleId' | 'scope' | 'resolvedBy' | 'resolvedFrom' | 'resolvedByDeviceId'
>;

/** An entry without a verdict — every `recorded` one: its verdict columns are written empty. */
const NO_VERDICT: VerdictColumns = {
  requestId: null,
  auto: null,
  ruleId: null,
  scope: null,
  resolvedBy: null,
  resolvedFrom: null,
  resolvedByDeviceId: null,
};

/** The verdict's columns, the way {@link verdictOf} reads them back — or {@link NO_VERDICT}. */
function verdictColumns(verdict: AuditVerdict | null): VerdictColumns {
  if (verdict === null) {
    return NO_VERDICT;
  }

  const { requestId, auto, ruleId, scope, resolvedBy, resolvedFrom } = verdict;
  return {
    requestId,
    auto,
    ruleId,
    scope,
    resolvedBy: resolvedBy?.value ?? null,
    resolvedFrom,
    resolvedByDeviceId: verdict.resolvedByDeviceId ?? null,
  };
}
