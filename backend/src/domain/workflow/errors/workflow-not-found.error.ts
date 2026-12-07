import { DomainError } from '@domain/shared';

/** No workflow with that id for the caller — `404`. One of somebody else's answers the same. */
export class WorkflowNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_NOT_FOUND';
  readonly messageKey = 'workflow.error.notFound';

  constructor(readonly workflowId: string) {
    super(`workflow ${workflowId} not found`);
  }
}
