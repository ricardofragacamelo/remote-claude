import { DeviceNotFoundError } from '@domain/auth';
import type { Device, UserId } from '@domain/auth';
import type { DeviceContext } from './device-context';
import type { DeviceConnections } from './ports/device-connections.port';

/** What one revocation came to: the device as it stands, and whether this call is what revoked it. */
export interface DeviceRevocation {
  readonly device: Device;

  /** `false` — it was revoked already, by an earlier click or by one racing this one (S-09, S-43). */
  readonly revoked: boolean;
}

/**
 * Why a revocation happened, when it was not somebody clicking — written to the trail's `details`
 * (plan 17, D-09: the sweep revoking an approved device nobody has opened, `{ by: 'job', reason:
 * 'inactive' }`). Absent is the person, from the browser, which is what every revocation was before.
 */
export type DeviceRevocationCause = Readonly<Record<string, string>>;

/**
 * Taking a phone out, and making it stick before the next tool call.
 *
 * Three things happen and the order matters. The row is written first, so nothing that arrives
 * after this point can be authorised; then the open sockets of that installation are closed with
 * `4401`, because a socket that stays open goes on answering permission requests until the access
 * token expires — up to fifteen minutes of a revocation that revoked nothing; then it reaches the
 * trail.
 *
 * Closing the sockets happens even when the device was **already** revoked. Revoking twice is a
 * no-op on the row (S-09) and is often somebody clicking again precisely because the phone is
 * still connected.
 *
 * What this cannot do, and what the plan records as
 * [D-18](../../../../docs/plans/02-mobile-approval/decisions.md): reach into the identity provider
 * and revoke the refresh token itself. The backend never holds the app's refresh token — it is a
 * Resource Server, and the app renews directly against the provider. What revocation guarantees is
 * that the credential stops working **here**, on every transport, from this instant.
 */
export class RevokeDeviceUseCase {
  constructor(
    private readonly context: DeviceContext,
    private readonly connections: DeviceConnections,
  ) {}

  /** @throws {DeviceNotFoundError} when no device of this user has that id */
  async execute(userId: UserId, deviceId: string): Promise<Device> {
    return (await this.revocation(userId, deviceId)).device;
  }

  /**
   * The same revocation, saying whether this call is the one that revoked — what the batch reports
   * per item (`revoked` or `unchanged`, plan 17, D-07) and what the sweep counts.
   *
   * @param cause why, when it was not a person — it goes to the trail's `details`
   * @throws {DeviceNotFoundError} when no device of this user has that id
   */
  async revocation(
    userId: UserId,
    deviceId: string,
    cause: DeviceRevocationCause | null = null,
  ): Promise<DeviceRevocation> {
    const device = await this.context.devices.findById(userId, deviceId);
    if (device === null) {
      throw new DeviceNotFoundError(deviceId);
    }

    const at = this.context.clock.now();
    const revoked = device.revoke(at);

    // Guarded on "not revoked yet": when two revocations race, one writes and one finds nothing to
    // do — and only the one that wrote reaches the trail (plan 17, B-05).
    const already = revoked === device;
    const stored = already ? null : await this.context.devices.revoke(revoked);
    const current = stored ?? (already ? device : await this.alreadyRevoked(userId, deviceId));

    this.connections.closeForDevice(userId, device.installId);

    if (stored !== null) {
      await this.context.trail.execute({
        userId,
        kind: 'device.revoked',
        subjectId: device.id,
        subjectLabel: stored.displayName,
        ...(cause === null ? {} : { details: cause }),
        at,
      });
    }

    return { device: current, revoked: stored !== null };
  }

  /**
   * The device as it stands when this call revoked nothing — it was revoked already, by a click
   * before this one or by one racing it.
   *
   * @throws {DeviceNotFoundError} when the row is gone in the meantime (a pending one, swept)
   */
  private async alreadyRevoked(userId: UserId, deviceId: string): Promise<Device> {
    const current = await this.context.devices.findById(userId, deviceId);
    if (current === null) {
      throw new DeviceNotFoundError(deviceId);
    }

    return current;
  }
}
