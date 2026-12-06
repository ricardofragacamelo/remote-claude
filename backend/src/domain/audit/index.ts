/** Public surface of the `audit` domain. Another domain imports this file, never a deep path. */
export { AuditEntry } from './entities/audit-entry.entity';
export type {
  AuditDecision,
  AuditEntryDraft,
  AuditEntrySnapshot,
  AuditLink,
  AuditOrigin,
  AuditVerdict,
  ToolOutcome,
  ToolOutcomeStatus,
} from './entities/audit-entry.entity';
export {
  AUDIT_DECISIONS,
  AUDIT_TRAIL_DECISIONS,
  NO_LINK,
  TOOL_OUTCOME_STATUSES,
  isAuditDecision,
} from './entities/audit-entry.entity';
export { disclosedInput } from './services/disclosed-input';
export { assembleInvocation } from './services/invocation';
export type {
  Invocation,
  InvocationDecisionState,
  InvocationLine,
  InvocationLiveness,
  InvocationOutcomeState,
} from './services/invocation';
export { isUlid, ulidInstant } from './services/ulid-instant';
export { AuditTrailForbiddenError } from './errors/audit-trail-forbidden.error';
export { AuditEntryNotFoundError } from './errors/audit-entry-not-found.error';
export { AuditEntryPurgedError } from './errors/audit-entry-purged.error';
export { AuditExportTooLargeError } from './errors/audit-export-too-large.error';
export { AuditExportUnrecordedError } from './errors/audit-export-unrecorded.error';
export { AuditViewForbiddenError } from './errors/audit-view-forbidden.error';
export {
  AuditViewLimitReachedError,
  AuditViewNameTakenError,
  AuditViewNotFoundError,
} from './errors/audit-view.errors';
export { AuditEvent } from './entities/audit-event.entity';
export type { AuditEventDraft } from './entities/audit-event.entity';
export { AUDIT_EVENT_KINDS, isAuditEventKind } from './value-objects/audit-event-kind.value-object';
export type { AuditEventKind } from './value-objects/audit-event-kind.value-object';
export { ToolInput } from './value-objects/tool-input.value-object';
export { AuditUnavailableError } from './errors/audit-unavailable.error';
export {
  AUDIT_PURGE_TRIGGERS,
  AUDIT_RETENTION_FLOOR_DAYS,
  AUDIT_TRAILS,
  retentionCutoff,
} from './value-objects/retention.value-object';
export type { AuditPurgeTrigger, AuditTrail } from './value-objects/retention.value-object';
