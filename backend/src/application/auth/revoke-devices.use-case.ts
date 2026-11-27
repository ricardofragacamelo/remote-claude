import { DeviceNotFoundError } from '@domain/auth';
import type { UserId } from '@domain/auth';
import type { RevokeDeviceUseCase } from './revoke-device.use-case';

/** The most devices one batch revokes (plan 17, D-07) — the edge refuses more before anything runs. */
export const DEVICE_REVOCATION_BATCH_LIMIT = 50;

/**
 * What happened to one device of a batch:
 *
 * - `revoked` — this batch took it out (or refused it, when it was pending);
 * - `unchanged` — it was revoked already; nothing new reached the trail, and its sockets were closed
 *   anyway (02 · S-09);
 * - `notFound` — no device of this user has that id, whether it exists for somebody else or not;
 * - `failed` — the revocation did not complete: the trail could not take it, say. Its `error` says
 *   why, and the items before and after it stand.
 */
export type DeviceRevocationOutcome = 'revoked' | 'unchanged' | 'notFound' | 'failed';

/** One item of the answer. `error` is set exactly when the outcome is `notFound` or `failed`. */
export interface DeviceRevocationResult {
  readonly deviceId: string;
  readonly outcome: DeviceRevocationOutcome;
  readonly error: unknown;
}

/**
 * Revoking — or refusing — several devices in one request (plan 17, D-07).
 *
 * **Per item**, over the single revocation that already exists: each device is written, its sockets
 * closed with `4401` and its line written to the trail, in that order, exactly as one click does. Not
 * atomic, on purpose: a batch that revoked three and failed on the fourth leaves the three revoked —
 * undoing a revocation is precisely what this plan exists to make impossible.
 *
 * One at a time, in the order given, so the answer reads in the order asked and two items never
 * race each other for the trail. An id given twice is revoked once and answered once (S-46).
 */
export class RevokeDevicesUseCase {
  constructor(private readonly revoke: RevokeDeviceUseCase) {}

  async execute(
    userId: UserId,
    deviceIds: readonly string[],
  ): Promise<readonly DeviceRevocationResult[]> {
    const results: DeviceRevocationResult[] = [];

    for (const deviceId of new Set(deviceIds)) {
      results.push(await this.one(userId, deviceId));
    }

    return results;
  }

  /**
   * One device, answered rather than thrown: a failure of one item is that item's outcome, and the
   * error travels with it to the edge, which logs it and puts its envelope in the answer.
   */
  private async one(userId: UserId, deviceId: string): Promise<DeviceRevocationResult> {
    try {
      const { revoked } = await this.revoke.revocation(userId, deviceId);

      return { deviceId, outcome: revoked ? 'revoked' : 'unchanged', error: null };
    } catch (error) {
      return {
        deviceId,
        outcome: error instanceof DeviceNotFoundError ? 'notFound' : 'failed',
        error,
      };
    }
  }
}

/** Whether every item of a batch was taken out — the `200`; anything else is the `207`. */
export function everyDeviceRevoked(results: readonly DeviceRevocationResult[]): boolean {
  return results.every((result) => result.outcome === 'revoked' || result.outcome === 'unchanged');
}
