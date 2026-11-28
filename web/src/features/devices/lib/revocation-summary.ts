import type { Device, DeviceRevocation } from '../types/device';

/** One device the batch did not revoke, by name, and why — the server's own envelope. */
export interface RevocationFailure {
  readonly deviceId: string;
  readonly name: string;
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/**
 * What a revocation did, per item (plan 17, B-20, S-95, S-96): how many were taken out — `unchanged`
 * counts, it was revoked already — and which were not, by name, with the reason. Nothing that passed
 * hides behind an error.
 */
export interface RevocationSummary {
  readonly revoked: number;
  readonly failed: readonly RevocationFailure[];
}

/** The answer of the batch, with the names the person saw in the confirmation. */
export function summarize(
  results: readonly DeviceRevocation[],
  asked: readonly Device[],
): RevocationSummary {
  const names = new Map(asked.map((device) => [device.id, device.displayName]));
  const failed = results
    .filter((result) => result.outcome === 'notFound' || result.outcome === 'failed')
    .map((result) => ({
      deviceId: result.deviceId,
      name: names.get(result.deviceId) ?? result.deviceId,
      messageKey: result.error?.messageKey ?? 'common.error.unexpected',
      params: result.error?.params ?? {},
    }));

  return { revoked: results.length - failed.length, failed };
}

/** Whether a device can still be revoked — or, pending, refused. A revoked one is terminal. */
export function isRevocable(device: Device): boolean {
  return device.status !== 'revoked';
}

/** Whether every one of `devices` is pending: the question is then "refuse", not "revoke". */
export function onlyPending(devices: readonly Device[]): boolean {
  return devices.length > 0 && devices.every((device) => device.status === 'pending');
}
