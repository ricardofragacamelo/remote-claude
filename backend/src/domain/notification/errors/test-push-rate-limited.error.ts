import { DomainError } from '@domain/shared';

/**
 * A second test notification to the same device inside the interval (plan 17, D-06): one every
 * thirty seconds, or the button is a way to make somebody's phone ring on a loop.
 *
 * The same `RATE_LIMITED` code and `common.error.rateLimited` key as every other rate limit of this
 * backend, carried by this domain's own error for the reason `SearchRateLimitedError` gives:
 * `application/` never reaches into `shared/`. `scope: 'testPush'` says which limit, and
 * `retryAfterSeconds` becomes the `Retry-After` header.
 */
export class TestPushRateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly messageKey = 'common.error.rateLimited';

  constructor(retryAfterSeconds: number) {
    super(`a test notification to this device was sent less than the interval ago`, {
      scope: 'testPush',
      limit: 1,
      retryAfterSeconds,
    });
  }
}
