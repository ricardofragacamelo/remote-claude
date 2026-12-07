import { DomainError } from '@domain/shared';

/** A manual run of a workflow with no active version — `409`. */
export class WorkflowNotActiveError extends DomainError {
  readonly code = 'WORKFLOW_NOT_ACTIVE';
  readonly messageKey = 'workflow.error.notActive';

  constructor(readonly workflowId: string) {
    super(`workflow ${workflowId} is not active`);
  }
}
