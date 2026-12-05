import { DomainError } from '@domain/shared';

/**
 * It existed, the ninety-day retention took it, and it does not come back (plan 14, D-07) — `410`.
 *
 * Said when the instant the ULID was minted at is older than the latest cutoff the purge reached in
 * that trail. Never how many rows the purge took: that is the machine's, every user's.
 */
export class AuditEntryPurgedError extends DomainError {
  readonly code = 'AUDIT_ENTRY_PURGED';
  readonly messageKey = 'audit.error.entryPurged';

  constructor(id: string) {
    super(`the entry ${id} was removed by the retention`);
  }
}
