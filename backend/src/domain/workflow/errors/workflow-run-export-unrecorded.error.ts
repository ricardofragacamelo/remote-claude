import { DomainError } from '@domain/shared';

/**
 * The export could not be recorded in the trail, so nothing was exported (plan 33, ADR-028): `500`,
 * as the trail's own export (ADR-026) — a trail that does not record does not export.
 */
export class WorkflowRunExportUnrecordedError extends DomainError {
  readonly code = 'INTERNAL_ERROR';
  readonly messageKey = 'workflow.error.runExportUnrecorded';

  constructor(override readonly cause: unknown) {
    super('the export of runs could not be recorded in the trail, so nothing was exported', {});
  }
}
