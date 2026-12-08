import { DomainError } from '@domain/shared';

/**
 * A control, a remediation, a limit or an answer for a run that was imported — `409` (plan 33,
 * D-23). An imported run is history: it never runs here, whatever its state was at the origin.
 */
export class WorkflowRunImportedError extends DomainError {
  readonly code = 'WORKFLOW_RUN_IMPORTED';
  readonly messageKey = 'workflow.error.runImported';

  constructor(readonly runId: string) {
    super(`run ${runId} was imported and takes no control`);
  }
}
