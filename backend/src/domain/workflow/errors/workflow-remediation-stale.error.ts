import { DomainError } from '@domain/shared';

/**
 * The error is no longer open, or no longer offers that remediation — `409`: another screen
 * remedied it first. Says who, when it knows.
 */
export class WorkflowRemediationStaleError extends DomainError {
  readonly code = 'WORKFLOW_REMEDIATION_STALE';
  readonly messageKey = 'workflow.error.remediationStale';

  constructor(
    readonly runId: string,
    readonly remediedBy: string | null,
  ) {
    super(`run ${runId}: the error is no longer open`, { by: remediedBy });
  }
}
