import { DomainError } from '@domain/shared';

/** What of an import passed its ceiling (D-30). */
export type ImportCeiling = 'file' | 'zip' | 'unzipped' | 'entries';

/**
 * An import past one of its ceilings (plan 32, D-30, S-175, S-176) — `413`, refused before anything
 * is kept; an expanding `.zip` is stopped as it expands.
 */
export class WorkflowImportTooLargeError extends DomainError {
  readonly code = 'PAYLOAD_TOO_LARGE';
  readonly messageKey = 'common.error.payloadTooLarge';

  constructor(
    readonly ceiling: ImportCeiling,
    readonly limit: number,
  ) {
    super(`workflow import past its ${ceiling} ceiling of ${String(limit)}`, { ceiling, limit });
  }
}
