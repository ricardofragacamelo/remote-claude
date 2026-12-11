import { DomainError } from '@domain/shared';

/** Who remedied an error last, from where, when and how — what a `409` tells the other screen. */
export interface LastRemediation {
  readonly by: string;
  readonly from: string | null;
  readonly at: Date;
  readonly action: string;
}

/** What the `409` says of the last remediation — every field `null` when there was none. */
function paramsOf(last: LastRemediation | null): Readonly<Record<string, string | null>> {
  return last === null
    ? { by: null, from: null, at: null, action: null }
    : { by: last.by, from: last.from, at: last.at.toISOString(), action: last.action };
}

/**
 * The error is no longer open, or no longer offers that remediation — `409`: another screen
 * remedied it first. Says who, from where, when and with what, when it knows (plan 34, S-191).
 */
export class WorkflowRemediationStaleError extends DomainError {
  readonly code = 'WORKFLOW_REMEDIATION_STALE';
  readonly messageKey = 'workflow.error.remediationStale';
  readonly remediedBy: string | null;

  constructor(
    readonly runId: string,
    last: LastRemediation | null,
  ) {
    super(`run ${runId}: the error is no longer open`, paramsOf(last));
    this.remediedBy = last?.by ?? null;
  }
}
