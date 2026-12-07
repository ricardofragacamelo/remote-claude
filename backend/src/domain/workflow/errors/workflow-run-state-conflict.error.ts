import { DomainError } from '@domain/shared';

/** A control that does not apply to the state the run is in — `409`, naming the state. */
export class WorkflowRunStateConflictError extends DomainError {
  readonly code = 'WORKFLOW_RUN_STATE_CONFLICT';
  readonly messageKey = 'workflow.error.runStateConflict';

  constructor(
    readonly runId: string,
    readonly status: string,
    readonly control: string,
  ) {
    super(`run ${runId} is ${status}: ${control} does not apply`, { status, control });
  }
}
