import { DomainError } from '@domain/shared';

/** Which ceiling a follow of the log went past: the connection's own, or the server's. */
export type LogFollowLimitScope = 'connection' | 'server';

/**
 * One live follow of the backend's log too many — `429` (plan 18, B-04).
 *
 * A ceiling and not a degradation, as for a followed conversation: past it the follow is refused,
 * said with the limit, and the page stays readable without following. Every subscription is a
 * stream of batches on a connection that also carries sessions (R-08).
 */
export class LogFollowLimitError extends DomainError {
  readonly code = 'DIAG_LOG_FOLLOW_LIMIT';
  readonly messageKey = 'diagnostics.error.followLimit';

  constructor(
    readonly limit: number,
    readonly scope: LogFollowLimitScope,
  ) {
    super(`at most ${String(limit)} follows of the log per ${scope}`, { limit, scope });
  }
}
