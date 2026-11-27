import { INACTIVE_DEVICE_AFTER_MS, PENDING_DEVICE_TTL_MS, verificationCodeOf } from '@domain/auth';
import type { Device } from '@domain/auth';
import type { Clock } from '@domain/shared';
import type { DeviceConnections } from './ports/device-connections.port';

/**
 * A device as the screen reads it (plan 17, B-09): the entity, and what is known about it that is
 * not in its row — computed, never stored.
 */
export interface DeviceView {
  readonly device: Device;

  /** Derived from the installation id; the same on the phone (D-04). */
  readonly verificationCode: string;

  /** Whether a socket of this installation is open now — from memory, never persisted (D-02). */
  readonly connected: boolean;

  /** The instant a pending registration stops being approvable; `null` for any other status. */
  readonly pendingExpiresAt: Date | null;

  /** Approved, and unseen past the threshold (D-09). Only a flag. */
  readonly inactive: boolean;
}

/**
 * Turns a device into what the screen reads about it.
 *
 * One place for the four derived facts, so the list, the detail and every route that answers one
 * device say the same thing about it — the registration's `201` included, which is where the app
 * reads its verification code (D-04).
 */
export class DeviceViews {
  /**
   * @param inactiveAfterMs how long an approved device may go unseen before it reads as inactive —
   *   `RC_DEVICE_INACTIVE_AFTER_DAYS`, thirty days unless configured (plan 17, B-14)
   */
  constructor(
    private readonly connections: DeviceConnections,
    private readonly clock: Clock,
    private readonly inactiveAfterMs: number = INACTIVE_DEVICE_AFTER_MS,
    private readonly ttlMs: number = PENDING_DEVICE_TTL_MS,
  ) {}

  view(device: Device): DeviceView {
    return {
      device,
      verificationCode: verificationCodeOf(device.installId),
      connected: this.connections.countForDevice(device.userId, device.installId) > 0,
      pendingExpiresAt: device.pendingExpiresAt(this.ttlMs),
      inactive: device.isInactive(this.clock.now(), this.inactiveAfterMs),
    };
  }

  /**
   * Whether the screen may show this device at all: a pending registration past its deadline is
   * gone, whether or not the sweep has run yet — the same rule that refuses to approve it (S-29).
   */
  isVisible(device: Device): boolean {
    return !device.hasPendingExpired(this.clock.now(), this.ttlMs);
  }
}
