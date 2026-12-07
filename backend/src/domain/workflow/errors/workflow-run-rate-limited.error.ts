import { DomainError } from '@domain/shared';

/**
 * A manual run past the `maxRunsPerHour` of the workflow — `429` (plan 32, S-83). The same code and
 * key as every rate limit of this backend, with `scope: 'workflowRuns'`; `retryAfterSeconds` becomes
 * the `Retry-After`.
 */
export class WorkflowRunRateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly messageKey = 'common.error.rateLimited';

  constructor(limit: number, retryAfterSeconds: number) {
    super(`a workflow ran ${String(limit)} times in the last hour`, {
      scope: 'workflowRuns',
      limit,
      retryAfterSeconds,
    });
  }
}
