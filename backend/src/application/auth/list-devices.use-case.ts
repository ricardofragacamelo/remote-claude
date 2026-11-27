import { DeviceNotFoundError } from '@domain/auth';
import type { UserId } from '@domain/auth';
import type { DeviceView, DeviceViews } from './device-views';
import type { DeviceRepository } from './ports/device.repository';
import type { PushReadiness } from './ports/push-readiness.port';

/** The devices of one user, and whether this server can reach any of them by push at all. */
export interface DeviceOverview {
  readonly devices: readonly DeviceView[];
  readonly pushConfigured: boolean;
}

/**
 * The devices of one user, for the screen that approves them.
 *
 * Only theirs. A device of somebody else is not listed at all, rather than listed and refused:
 * the list is where a person recognises their own phone, and a row they cannot act on is noise
 * that makes recognising the right one harder.
 *
 * **Pending first** — they are what the screen is asking the person to do something about — then by
 * last access (plan 17, B-09). Revoked devices stay in (D-10: the screen's default filter hides
 * them). A pending registration past its deadline is out, even before the sweep removes it (S-29).
 */
export class ListDevicesUseCase {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly views: DeviceViews,
    private readonly push: PushReadiness,
  ) {}

  async execute(userId: UserId): Promise<DeviceOverview> {
    const [devices, pushConfigured] = await Promise.all([
      this.devices.findByUser(userId),
      this.push.isConfigured(),
    ]);

    const visible = devices
      .filter((device) => this.views.isVisible(device))
      .map((device) => this.views.view(device))
      .sort(byPendingThenLastSeen);

    return { devices: visible, pushConfigured };
  }
}

/**
 * One device of one user, in the same shape as an entry of the list.
 *
 * A device of somebody else answers exactly what one that does not exist answers (S-31), and so
 * does a pending registration past its deadline — it is not on the list either.
 */
export class GetDeviceUseCase {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly views: DeviceViews,
  ) {}

  /** @throws {DeviceNotFoundError} when this user has no visible device with that id */
  async execute(userId: UserId, deviceId: string): Promise<DeviceView> {
    const device = await this.devices.findById(userId, deviceId);

    if (device === null || !this.views.isVisible(device)) {
      throw new DeviceNotFoundError(deviceId);
    }

    return this.views.view(device);
  }
}

/** Pending before anything else; inside each group, the most recently seen first. */
function byPendingThenLastSeen(a: DeviceView, b: DeviceView): number {
  const pendingFirst =
    Number(b.device.status === 'pending') - Number(a.device.status === 'pending');

  return pendingFirst !== 0
    ? pendingFirst
    : b.device.snapshot().lastSeenAt.getTime() - a.device.snapshot().lastSeenAt.getTime();
}
