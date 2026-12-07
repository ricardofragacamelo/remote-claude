import { DomainError } from '@domain/shared';

/**
 * A manual run its `concurrency` refuses — `409`: `skip` with one running, or `parallel` with
 * `maxParallel` running (D-17).
 */
export class WorkflowAlreadyRunningError extends DomainError {
  readonly code = 'WORKFLOW_ALREADY_RUNNING';
  readonly messageKey = 'workflow.error.alreadyRunning';

  constructor(
    readonly workflowId: string,
    readonly maxParallel: number,
  ) {
    super(`workflow ${workflowId} already runs ${String(maxParallel)} at once`, { maxParallel });
  }
}
