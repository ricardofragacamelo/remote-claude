import type { DeviceRepository } from '@application/auth';
import { Device } from '@domain/auth';
import type { DevicePushDelivery, UserId } from '@domain/auth';

/**
 * The devices, in a map.
 *
 * Keyed by the pair `(userId, installId)`, which is the unique key of the table — a fake that
 * allows two rows where the schema allows one is a fake that hides the bug it was meant to catch,
 * and this is precisely the key D-10 exists about.
 *
 * Every write keeps the guard the SQL keeps (plan 17, B-05): a transition happens only from the
 * status it starts from, and no other write touches the status. A fake that wrote the whole entity
 * back would let a use case pass here that undoes a revocation against PostgreSQL.
 */
export class InMemoryDeviceRepository implements DeviceRepository {
  readonly rows = new Map<string, Device>();

  /** How many writes reached the table, so a test can assert that a no-op wrote nothing. */
  writes = 0;

  /**
   * Runs right before the next write of the kind named, once — the moment another request lands
   * between this one's read and its write (plan 17, B-05).
   */
  private readonly interleaved = new Map<string, () => void>();

  seed(...devices: readonly Device[]): this {
    for (const device of devices) {
      this.rows.set(key(device.userId, device.installId), device);
    }

    return this;
  }

  /** Makes `race` happen right before the next `write` — the interleaving a test is about. */
  before(write: 'insert' | 'refresh' | 'approve' | 'revoke' | 'relabel', race: () => void): this {
    this.interleaved.set(write, race);
    return this;
  }

  findByInstallId(userId: UserId, installId: string): Promise<Device | null> {
    return Promise.resolve(this.rows.get(key(userId, installId)) ?? null);
  }

  findById(userId: UserId, deviceId: string): Promise<Device | null> {
    return Promise.resolve(this.byId(userId, deviceId));
  }

  findByUser(userId: UserId): Promise<readonly Device[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((device) => device.userId.equals(userId))
        .sort((a, b) => b.snapshot().lastSeenAt.getTime() - a.snapshot().lastSeenAt.getTime()),
    );
  }

  findApprovedByUser(userId: UserId): Promise<readonly Device[]> {
    return Promise.resolve(
      [...this.rows.values()].filter(
        (device) => device.userId.equals(userId) && device.status === 'approved',
      ),
    );
  }

  insert(device: Device): Promise<boolean> {
    this.race('insert');
    const id = key(device.userId, device.installId);

    if (this.rows.has(id)) {
      return Promise.resolve(false);
    }

    this.writes += 1;
    this.rows.set(id, device);
    return Promise.resolve(true);
  }

  refresh(device: Device): Promise<Device | null> {
    this.race('refresh');
    const reported = device.snapshot();

    return this.update(
      device,
      () => true,
      (current) => {
        const lastSeenAt =
          reported.lastSeenAt > current.lastSeenAt ? reported.lastSeenAt : current.lastSeenAt;

        return {
          ...current,
          name: reported.name,
          platform: reported.platform,
          appVersion: reported.appVersion,
          pushToken: reported.pushToken,
          locale: reported.locale,
          model: reported.model,
          osVersion: reported.osVersion,
          notificationPermission: reported.notificationPermission,
          lastSeenAt,
        };
      },
    );
  }

  approve(device: Device): Promise<Device | null> {
    this.race('approve');

    return this.update(
      device,
      (current) => current.status === 'pending',
      (current) => ({ ...current, status: 'approved', approvedAt: device.snapshot().approvedAt }),
    );
  }

  revoke(device: Device): Promise<Device | null> {
    this.race('revoke');

    return this.update(
      device,
      (current) => current.status !== 'revoked',
      (current) => ({ ...current, status: 'revoked', revokedAt: device.snapshot().revokedAt }),
    );
  }

  async forgetPushToken(userId: UserId, deviceId: string, refusedToken: string): Promise<boolean> {
    const current = this.byId(userId, deviceId);

    if (current === null || current.pushToken !== refusedToken) {
      return false;
    }

    return (
      (await this.update(
        current,
        () => true,
        (state) => ({ ...state, pushToken: null }),
      )) !== null
    );
  }

  async touch(userId: UserId, installId: string, at: Date, windowMs: number): Promise<boolean> {
    const current = this.rows.get(key(userId, installId)) ?? null;

    if (
      current === null ||
      current.status === 'revoked' ||
      current.snapshot().lastSeenAt.getTime() >= at.getTime() - windowMs
    ) {
      return false;
    }

    return (
      (await this.update(
        current,
        () => true,
        (state) => ({ ...state, lastSeenAt: at }),
      )) !== null
    );
  }

  async recordPushDelivery(
    userId: UserId,
    deviceId: string,
    delivery: DevicePushDelivery,
  ): Promise<boolean> {
    const current = this.byId(userId, deviceId);
    const last = current?.snapshot().lastPush ?? null;

    if (current === null || (last !== null && last.at > delivery.at)) {
      return false;
    }

    return (
      (await this.update(
        current,
        () => true,
        (state) => ({ ...state, lastPush: delivery }),
      )) !== null
    );
  }

  relabel(device: Device): Promise<Device | null> {
    this.race('relabel');

    return this.update(
      device,
      () => true,
      (current) => ({ ...current, label: device.snapshot().label }),
    );
  }

  findApprovedUnseenSince(seenBefore: Date): Promise<readonly Device[]> {
    return Promise.resolve(
      [...this.rows.values()].filter(
        (device) => device.status === 'approved' && device.snapshot().lastSeenAt < seenBefore,
      ),
    );
  }

  deleteExpiredPending(registeredBefore: Date): Promise<readonly Device[]> {
    const doomed = [...this.rows.values()].filter(
      (device) => device.status === 'pending' && device.snapshot().registeredAt < registeredBefore,
    );

    for (const device of doomed) {
      this.rows.delete(key(device.userId, device.installId));
    }

    return Promise.resolve(doomed);
  }

  /** Removes a device, as the sweep or another request would. */
  remove(device: Device): void {
    this.rows.delete(key(device.userId, device.installId));
  }

  private byId(userId: UserId, deviceId: string): Device | null {
    return (
      [...this.rows.values()].find(
        (device) => device.id === deviceId && device.userId.equals(userId),
      ) ?? null
    );
  }

  /** The one guarded `UPDATE … RETURNING` every write is: `null` when nothing matched. */
  private update(
    device: Device,
    guard: (current: ReturnType<Device['snapshot']>) => boolean,
    change: (current: ReturnType<Device['snapshot']>) => ReturnType<Device['snapshot']>,
  ): Promise<Device | null> {
    const current = this.byId(device.userId, device.id);

    if (current === null || !guard(current.snapshot())) {
      return Promise.resolve(null);
    }

    const updated = Device.restore(change(current.snapshot()));
    this.writes += 1;
    this.rows.set(key(updated.userId, updated.installId), updated);
    return Promise.resolve(updated);
  }

  private race(write: string): void {
    const race = this.interleaved.get(write);

    if (race !== undefined) {
      this.interleaved.delete(write);
      race();
    }
  }
}

/** `JSON.stringify` of the pair rather than a separator: an install id may contain anything. */
function key(userId: UserId, installId: string): string {
  return JSON.stringify([userId.value, installId]);
}
