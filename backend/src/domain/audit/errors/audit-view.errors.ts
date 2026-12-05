import { DomainError } from '@domain/shared';

/** A saved view that does not exist — deleted, or opened by an old link (plan 14, D-10) — `404`. */
export class AuditViewNotFoundError extends DomainError {
  readonly code = 'AUDIT_VIEW_NOT_FOUND';
  readonly messageKey = 'audit.error.viewNotFound';

  constructor(viewId: string) {
    super(`no saved view ${viewId}`, { viewId });
  }
}

/** The user already has a saved view of that name — `409`. */
export class AuditViewNameTakenError extends DomainError {
  readonly code = 'AUDIT_VIEW_NAME_TAKEN';
  readonly messageKey = 'audit.error.viewNameTaken';

  constructor(name: string) {
    super(`a saved view named ${name} already exists`, { name });
  }
}

/** Past the ceiling of saved views per user — `422`: delete one first. */
export class AuditViewLimitReachedError extends DomainError {
  readonly code = 'AUDIT_VIEW_LIMIT_REACHED';
  readonly messageKey = 'audit.error.viewLimitReached';

  constructor(limit: number) {
    super(`a user keeps at most ${String(limit)} saved views`, { limit });
  }
}
