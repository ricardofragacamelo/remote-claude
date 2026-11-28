import { DomainError } from '@domain/shared';

/**
 * "Check again" asked too often (plan 18, D-16): six a minute per user.
 *
 * The same `RATE_LIMITED` code and `common.error.rateLimited` key as every other rate limit of this
 * backend, carried by this domain's own error for the reason `SearchRateLimitedError` gives:
 * `application/` never reaches into `shared/`. `scope: 'health'` says which limit, and
 * `retryAfterSeconds` becomes the `Retry-After` header.
 */
export class HealthRunRateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly messageKey = 'common.error.rateLimited';

  constructor(limit: number, retryAfterSeconds: number) {
    super(`the health of the installation was checked more than ${String(limit)} times a minute`, {
      scope: 'health',
      limit,
      retryAfterSeconds,
    });
  }
}
