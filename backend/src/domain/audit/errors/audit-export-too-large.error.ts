import { DomainError } from '@domain/shared';

/**
 * An export with more invocations than the ceiling (plan 14, D-14) — `422`, refused before the
 * first byte, never cut in the middle. The screen suggests narrowing the period or the folder.
 */
export class AuditExportTooLargeError extends DomainError {
  readonly code = 'AUDIT_EXPORT_TOO_LARGE';
  readonly messageKey = 'audit.error.exportTooLarge';

  constructor(
    readonly limit: number,
    readonly count: number,
  ) {
    super(`the export would have ${String(count)} invocations, more than ${String(limit)}`, {
      limit,
      count,
    });
  }
}
