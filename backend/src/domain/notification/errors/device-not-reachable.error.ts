import { DomainError } from '@domain/shared';

/**
 * Why a test notification has nowhere to go.
 *
 * - `notApproved` — the device is pending or revoked: a permission push only ever reaches an
 *   approved device, and testing another path would prove nothing;
 * - `noPushToken` — the app never sent a token, so there is no address to send to;
 * - `tokenRejected` — the provider refused the token: it was forgotten, the device stays approved,
 *   and opening the app sends a new one;
 * - `appTooOld` — the app predates the `test` kind and would not show it.
 */
export const DEVICE_UNREACHABLE_REASONS = [
  'notApproved',
  'noPushToken',
  'tokenRejected',
  'appTooOld',
] as const;

export type DeviceUnreachableReason = (typeof DEVICE_UNREACHABLE_REASONS)[number];

/**
 * A test notification that cannot reach the device it was asked for.
 *
 * `409`, a conflict with the state of the device — not a failure of the provider (that is
 * {@link import('./push-provider-failed.error').PushProviderFailedError}) and never a `200` with
 * a failure in its body. `params.reason` says which state, so the screen can name the next step
 * ([17 · D-06](../../../../../docs/plans/17-devices/decisions.md#d-06--push-de-teste)).
 */
export class DeviceNotReachableError extends DomainError {
  readonly code = 'DEVICE_NOT_REACHABLE';
  readonly messageKey = 'devices.error.notReachable';

  constructor(readonly reason: DeviceUnreachableReason) {
    super(`the device cannot be reached by a test notification: ${reason}`, { reason });
  }
}
