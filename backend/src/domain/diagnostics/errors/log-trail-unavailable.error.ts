import { DomainError } from '@domain/shared';

/** How long a client waits before trying again while the trail is down. */
export const LOG_TRAIL_RETRY_AFTER_SECONDS = 5;

/**
 * The trail could not record an export of the log or a change of the backend's level, so neither
 * happened — `503` (plan 18, D-06, D-07).
 *
 * An export is the only way the log of every user leaves the machine in a file, and a raised level
 * has no deadline: both are written to the trail **before** they happen, and without the trail they
 * do not. `SERVICE_UNAVAILABLE`, as the trail of a file write: a database that is out is a
 * dependency that is out, never a bug of the caller's.
 */
export class LogTrailUnavailableError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';
  readonly messageKey = 'diagnostics.error.trailUnavailable';

  constructor(
    /** What the trail said. `override` because `Error` already declares a `cause`. */
    override readonly cause: unknown,
  ) {
    super('the trail could not record a fact of the log; nothing was done', {
      retryAfterSeconds: LOG_TRAIL_RETRY_AFTER_SECONDS,
    });
  }
}
