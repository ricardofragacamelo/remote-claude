import { DomainError } from '@domain/shared';

/**
 * The active probe asked for again too soon (plan 18, D-14).
 *
 * The same `RATE_LIMITED` code and `common.error.rateLimited` key as every other rate limit of this
 * backend. `scope: 'claudeProbe'` is the extension's own — the core never names it — and
 * `retryAfterSeconds` becomes the `Retry-After` header.
 */
export class ProbeRateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly messageKey = 'common.error.rateLimited';

  constructor(limit: number, retryAfterSeconds: number) {
    super(`the engine was probed more than ${String(limit)} times in the window`, {
      scope: 'claudeProbe',
      limit,
      retryAfterSeconds,
    });
  }
}
