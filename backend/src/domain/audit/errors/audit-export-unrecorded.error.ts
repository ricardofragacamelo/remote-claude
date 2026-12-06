import { DomainError } from '@domain/shared';

/**
 * The export could not be written to the trail, so nothing was exported (plan 14, B-31, S-129,
 * ADR-026): an export the trail cannot account for afterwards is the one it must never let out.
 */
export class AuditExportUnrecordedError extends DomainError {
  readonly code = 'INTERNAL_ERROR';
  readonly messageKey = 'audit.error.exportUnrecorded';

  constructor(override readonly cause: unknown) {
    super('the export could not be recorded in the trail, so nothing was exported', {});
  }
}
