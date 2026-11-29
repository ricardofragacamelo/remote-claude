import { DomainError } from '@domain/shared';

/** How long a refusal for a database that cannot weigh a budget asks to wait (S-104). */
export const ADMISSION_UNAVAILABLE_RETRY_SECONDS = 5;

/**
 * A blocking budget could not be weighed — the usage database did not answer — and the turn is
 * refused (plan 16, D-12, S-104) — `503`. Whoever asked to be blocked is not unblocked by a failure.
 */
export class UsageAdmissionUnavailableError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';
  readonly messageKey = 'usage.error.admissionUnavailable';

  constructor() {
    super('the usage database could not weigh a blocking budget', {
      retryAfterSeconds: ADMISSION_UNAVAILABLE_RETRY_SECONDS,
    });
  }
}
