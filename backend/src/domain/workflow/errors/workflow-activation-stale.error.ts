import { DomainError } from '@domain/shared';

/** The hash sent to activate is not the one of that version — `409`: what was reviewed is not it. */
export class WorkflowActivationStaleError extends DomainError {
  readonly code = 'WORKFLOW_ACTIVATION_STALE';
  readonly messageKey = 'workflow.error.activationStale';

  constructor(
    readonly workflowId: string,
    readonly version: number,
  ) {
    super(`activation of workflow ${workflowId} version ${String(version)} is stale`, { version });
  }
}
