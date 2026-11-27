/**
 * Where a device is in its life.
 *
 * `pending` watches and does not decide; `approved` decides; `revoked` does neither and is
 * terminal. A pending registration nobody ever approved is removed rather than given a fourth
 * state — see docs/plans/02-mobile-approval/decisions.md#d-11--o-pendente-esquecido.
 */
export const DEVICE_STATUSES = ['pending', 'approved', 'revoked'] as const;

export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

/** The operating systems the app is built for. Only Android is exercised in this plan (D-12). */
export const DEVICE_PLATFORMS = ['android', 'ios'] as const;

export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

/**
 * Whether the phone's operating system lets the app show a notification, as the app reports it.
 *
 * The same four words the app already works out for its own banner: `granted`, `denied`,
 * `notAsked` (the system has not asked the person yet) and `unavailable` (no notification service on
 * this device). It is what lets the screen tell "switched off on the phone" apart from a token
 * problem — see docs/plans/17-devices/decisions.md#d-05--o-estado-do-push.
 * Absent means the app did not say — an app older than plan 17 — and is never read as `denied`.
 */
export const DEVICE_NOTIFICATION_PERMISSIONS = [
  'granted',
  'denied',
  'notAsked',
  'unavailable',
] as const;

export type DeviceNotificationPermission = (typeof DEVICE_NOTIFICATION_PERMISSIONS)[number];

/**
 * What the last push to a device came to, as the provider answered it (plan 17, D-05).
 *
 * The same four words the dispatcher already tells apart: `delivered` (the provider took it — not
 * that anybody saw it), `tokenRejected` (the token is gone; it is erased and the device stays
 * approved), `rejected` (the provider refused the message itself) and `failed` (it could not be
 * reached). Only the word and its instant are kept about a device — never a title, a body or the
 * request it was about.
 */
export const DEVICE_PUSH_OUTCOMES = ['delivered', 'tokenRejected', 'rejected', 'failed'] as const;

export type DevicePushOutcome = (typeof DEVICE_PUSH_OUTCOMES)[number];

/** Whether `value` is a status this build knows. Used where a row is read back. */
export function isDeviceStatus(value: string): value is DeviceStatus {
  return (DEVICE_STATUSES as readonly string[]).includes(value);
}

/** Whether `value` is a platform this build knows. Used where a row is read back. */
export function isDevicePlatform(value: string): value is DevicePlatform {
  return (DEVICE_PLATFORMS as readonly string[]).includes(value);
}

/** Whether `value` is a notification permission this build knows. Used where a row is read back. */
export function isDeviceNotificationPermission(
  value: string,
): value is DeviceNotificationPermission {
  return (DEVICE_NOTIFICATION_PERMISSIONS as readonly string[]).includes(value);
}

/** Whether `value` is a push outcome this build knows. Used where a row is read back. */
export function isDevicePushOutcome(value: string): value is DevicePushOutcome {
  return (DEVICE_PUSH_OUTCOMES as readonly string[]).includes(value);
}
