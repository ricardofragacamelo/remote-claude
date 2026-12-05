import { DomainError } from '@domain/shared';

/**
 * An invocation or an event of the trail that never existed — or the pair `sessionId`/`toolUseId`
 * that has not been written yet, because a tool card is faster than the trail (plan 14, D-07) — `404`.
 */
export class AuditEntryNotFoundError extends DomainError {
  readonly code = 'AUDIT_ENTRY_NOT_FOUND';
  readonly messageKey = 'audit.error.entryNotFound';

  constructor(what: string) {
    super(`no entry of the trail is ${what}`);
  }
}
