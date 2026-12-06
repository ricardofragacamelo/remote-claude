import type { Device, UserId } from '@domain/auth';
import type { PushTarget } from '@domain/notification';
import type { PushTokenRegistry } from './ports/push-token-registry.port';

/** The approved devices that can actually be reached. A device with no token is not one. */
export function reachable(devices: readonly Device[]): PushTarget[] {
  return devices.flatMap((device) => {
    const token = device.pushToken;

    return token === null
      ? []
      : [{ deviceId: device.id, token, locale: device.locale } satisfies PushTarget];
  });
}

/**
 * Erases a token the provider refused, keeping the device approved.
 *
 * The token **as it was sent** goes with it, and the registry erases it only if it is still the
 * device's: a rotation that arrived in the meantime keeps its new token (plan 17, S-07), and a device
 * that has gone in the meantime matches nothing — which is not a failure either.
 */
export async function forgetRefused(
  tokens: PushTokenRegistry,
  userId: UserId,
  target: PushTarget,
): Promise<void> {
  await tokens.forget({ userId, deviceId: target.deviceId, token: target.token });
}
