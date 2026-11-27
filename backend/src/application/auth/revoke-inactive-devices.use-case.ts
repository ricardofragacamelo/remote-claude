import type { DeviceContext } from './device-context';
import type { DeviceRevocationCause, RevokeDeviceUseCase } from './revoke-device.use-case';

/** What the trail says about a revocation nobody clicked (plan 17, D-09). */
export const INACTIVE_REVOCATION_CAUSE: DeviceRevocationCause = { by: 'job', reason: 'inactive' };

/**
 * Revokes the approved devices nobody has opened for too long — **only** when an operator switched
 * it on (`RC_DEVICE_INACTIVE_REVOKE_DAYS`); off, the default, it does nothing at all (plan 17, D-09,
 * S-69).
 *
 * Through the very revocation a click makes: the row, the sockets closed with `4401`, the trail —
 * with `{ by: 'job', reason: 'inactive' }` in `details`, so "who revoked my phone?" has an answer.
 * Idempotent by construction: a revoked device is not approved any more, so the next run does not
 * find it, and two runs racing write one trail line between them (the guarded `UPDATE`, S-70).
 */
export class RevokeInactiveDevicesUseCase {
  /**
   * @param revokeAfterMs how long an approved device may go unseen before it is revoked — `null`
   *   when it never is
   */
  constructor(
    private readonly context: DeviceContext,
    private readonly revoke: RevokeDeviceUseCase,
    private readonly revokeAfterMs: number | null,
  ) {}

  /** @returns how many devices this run revoked */
  async execute(): Promise<number> {
    if (this.revokeAfterMs === null) {
      return 0;
    }

    const seenBefore = new Date(this.context.clock.now().getTime() - this.revokeAfterMs);
    const inactive = await this.context.devices.findApprovedUnseenSince(seenBefore);
    let revoked = 0;

    for (const device of inactive) {
      const revocation = await this.revoke.revocation(
        device.userId,
        device.id,
        INACTIVE_REVOCATION_CAUSE,
      );
      revoked += revocation.revoked ? 1 : 0;
    }

    return revoked;
  }
}
