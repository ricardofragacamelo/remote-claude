import { DomainError } from '@domain/shared';

/**
 * A second test mail inside the interval (plan 37, B-07, S-38): one every thirty seconds per user.
 *
 * The same `RATE_LIMITED` code and `common.error.rateLimited` key as every other limit of this
 * backend; `scope: 'testMail'` says which one, and `retryAfterSeconds` becomes the `Retry-After`.
 */
export class TestMailRateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly messageKey = 'common.error.rateLimited';

  constructor(retryAfterSeconds: number) {
    super('a test mail was sent less than the interval ago', {
      scope: 'testMail',
      limit: 1,
      retryAfterSeconds,
    });
  }
}
