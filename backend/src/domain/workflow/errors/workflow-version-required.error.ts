import { DomainError } from '@domain/shared';

/**
 * Saving a workflow with no `If-Match` — `428`, the code files and rules answer with for the same
 * reason (plan 32, D-03): two screens may be editing the same workflow.
 */
export class WorkflowVersionRequiredError extends DomainError {
  readonly code = 'PRECONDITION_REQUIRED';
  readonly messageKey = 'workflow.error.versionRequired';

  constructor(readonly workflowId: string) {
    super(`workflow ${workflowId} needs an If-Match with the version it was read at`);
  }
}
