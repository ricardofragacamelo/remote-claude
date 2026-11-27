import type { Device, DevicePushDelivery, UserId } from '@domain/auth';

/**
 * How devices are stored and read back.
 *
 * It answers entities, never rows, and every lookup is scoped by user — not as a convention but
 * because the unique key of a device **is** `(userId, installId)`: an unscoped `findByInstallId`
 * would be the query that hands one person's phone to another (D-10).
 *
 * **There is no `save`** (plan 17, B-05). A write that put back the whole entity would put back the
 * status the use case **read** — and a revocation that landed between the read and the write would
 * be undone. So the insert is the only write of a whole row; a **transition** (approve, revoke) is an
 * `UPDATE` guarded on the status it starts from, and says whether it happened; and every other write
 * is an `UPDATE` of its own columns that never touches the status
 * (docs/architecture/backend/05-persistence.md#o-device-do-celular).
 */
export interface DeviceRepository {
  /** The one device of this user with that installation id, or nothing. */
  findByInstallId(userId: UserId, installId: string): Promise<Device | null>;

  /** One device of this user by our id. A device of somebody else answers nothing (S-06). */
  findById(userId: UserId, deviceId: string): Promise<Device | null>;

  /** Every device of this user, most recently seen first. */
  findByUser(userId: UserId): Promise<readonly Device[]>;

  /** Every approved device of this user — who a push goes to (D-04). */
  findApprovedByUser(userId: UserId): Promise<readonly Device[]>;

  /**
   * Writes a device registered for the first time.
   *
   * @returns `false` when that installation of that user is already there — a second registration
   *   that raced this one and won. Nothing is overwritten.
   */
  insert(device: Device): Promise<boolean>;

  /**
   * Writes what the app reports about itself — name, platform, version, push token, language, model,
   * system version, notification permission — and moves the last access forward, never back.
   *
   * Never the status, never the owner's label, never the last push.
   *
   * @param device the device as {@link Device.refresh} left it
   * @returns the device as it now stands in the table — with the status it **has**, which may not be
   *   the one that was read — or `null` when the row is gone
   */
  refresh(device: Device): Promise<Device | null>;

  /**
   * `pending` → `approved`, guarded on `pending`.
   *
   * @param device the device as {@link Device.approve} left it
   * @returns the approved device, or `null` when it was no longer pending — approved or revoked in
   *   the meantime, or gone
   */
  approve(device: Device): Promise<Device | null>;

  /**
   * Anything → `revoked`, guarded on not being revoked already.
   *
   * @param device the device as {@link Device.revoke} left it
   * @returns the revoked device, or `null` when it was revoked already, or is gone
   */
  revoke(device: Device): Promise<Device | null>;

  /**
   * Erases the push token — **only** if it is still the one the provider refused (compare-and-clear).
   *
   * A rotation that arrived in the meantime wrote a new token, and erasing that one would leave the
   * phone unreachable for a reason nobody caused (S-07).
   *
   * @returns whether a token was erased
   */
  forgetPushToken(userId: UserId, deviceId: string, refusedToken: string): Promise<boolean>;

  /**
   * Moves the last access of a device that is not revoked to `at` — at most once per `windowMs`,
   * and never backwards (plan 17, D-02).
   *
   * @returns whether anything was written: `false` inside the window, for a revoked or unknown device
   */
  touch(userId: UserId, installId: string, at: Date, windowMs: number): Promise<boolean>;

  /**
   * Records the outcome of a push to a device — the word and the instant, nothing else (D-05).
   *
   * An outcome older than the one recorded does not replace it.
   *
   * @returns whether it was written: `false` for a device that is gone, or a stale outcome
   */
  recordPushDelivery(
    userId: UserId,
    deviceId: string,
    delivery: DevicePushDelivery,
  ): Promise<boolean>;

  /**
   * Writes the owner's label, and nothing else.
   *
   * @param device the device as {@link Device.rename} left it
   * @returns the device as it now stands, or `null` when it is gone
   */
  relabel(device: Device): Promise<Device | null>;

  /**
   * Every approved device, of **every** user, last seen before `seenBefore` — the sweep that revokes
   * the inactive ones asks this, and nothing that serves a request does (plan 17, D-09).
   */
  findApprovedUnseenSince(seenBefore: Date): Promise<readonly Device[]>;

  /**
   * Removes the pending registrations older than `registeredBefore`.
   *
   * @returns the devices it removed, so each one can reach the trail. Running it a second time
   *   removes nothing and returns an empty list, which is what makes the sweep idempotent (S-60).
   */
  deleteExpiredPending(registeredBefore: Date): Promise<readonly Device[]>;
}

export const DEVICE_REPOSITORY = Symbol('DeviceRepository');
