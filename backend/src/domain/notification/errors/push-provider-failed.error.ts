import { DomainError } from '@domain/shared';

/**
 * What the provider did with a message it did not deliver: `failed` (it could not — network,
 * outage) or `rejected` (it refused the message itself).
 *
 * A refused **token** is not here: that is the device, not the provider, and answers
 * `DEVICE_NOT_REACHABLE` with `tokenRejected`.
 */
export const PUSH_PROVIDER_FAILURES = ['failed', 'rejected'] as const;

export type PushProviderFailure = (typeof PUSH_PROVIDER_FAILURES)[number];

/**
 * The push provider did not deliver a test notification.
 *
 * `502`: a dependency upstream failed, not a bug of ours — the same class as `AGENT_UNAVAILABLE`,
 * and the distinction is what lets an alert tell the two apart
 * ([04-errors-and-http](../../../../../docs/architecture/shared/04-errors-and-http.md)).
 */
export class PushProviderFailedError extends DomainError {
  readonly code = 'PUSH_PROVIDER_FAILED';
  readonly messageKey = 'devices.error.pushProviderFailed';

  constructor(readonly delivery: PushProviderFailure) {
    super(`the push provider did not deliver the test notification: ${delivery}`, { delivery });
  }
}
