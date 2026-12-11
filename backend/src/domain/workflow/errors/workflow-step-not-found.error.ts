import { DomainError } from '@domain/shared';

/** A step the version that runs does not have — what a `resumeFrom` named (plan 34, S-86): `404`. */
export class WorkflowStepNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_STEP_NOT_FOUND';
  readonly messageKey = 'workflow.error.stepNotFound';

  constructor(
    readonly runId: string,
    readonly step: string,
  ) {
    super(`run ${runId} has no step ${step}`, { step });
  }
}
