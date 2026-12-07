import { DomainError } from '@domain/shared';

/** No run with that id for the caller — `404`. One of somebody else's answers the same. */
export class WorkflowRunNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_RUN_NOT_FOUND';
  readonly messageKey = 'workflow.error.runNotFound';

  constructor(readonly runId: string) {
    super(`workflow run ${runId} not found`);
  }
}
