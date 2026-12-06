import { DomainError } from '@domain/shared';

/** A saved view of somebody else's — `403`: it exists, and it is not the caller's (S-102). */
export class AuditViewForbiddenError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'audit.error.viewForbidden';

  constructor(viewId: string) {
    super(`the saved view ${viewId} belongs to somebody else`, { viewId });
  }
}
