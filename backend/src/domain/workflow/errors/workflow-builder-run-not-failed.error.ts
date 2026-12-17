import { DomainError } from '@domain/shared';

/** Asking the assistant why a run failed when it did not (plan 41, D-05, S-30): `409`. */
export class WorkflowBuilderRunNotFailedError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_RUN_NOT_FAILED';
  readonly messageKey = 'workflow.error.builderRunNotFailed';

  constructor(
    readonly runId: string,
    status: string,
  ) {
    super(`run ${runId} did not fail (${status})`, { status });
  }
}
