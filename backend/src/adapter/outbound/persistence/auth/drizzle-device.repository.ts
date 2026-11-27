import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';

import type { DeviceRepository } from '@application/auth';
import type { Device, DevicePushDelivery, UserId } from '@domain/auth';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { devices } from '@infra/database/schema';
import { runLogged } from '../query-logging';
import { reportedColumns, toEntity, toRow } from './device.mapper';

/**
 * `devices`, in PostgreSQL.
 *
 * Every read is scoped by user, and that is structural rather than careful: the unique key of a
 * device is `(user_id, install_id)`, so a query on `install_id` alone would be the one that hands
 * one person's phone to another (D-10).
 *
 * **No write puts back a status it read** (plan 17, B-05). The insert is the only statement that
 * writes a whole row; approving and revoking are `UPDATE … WHERE` the status they start from, and
 * `RETURNING` says whether they happened; every other write names its own columns and never the
 * status. Revoked is terminal in the database, not only in the entity.
 */
@Injectable()
export class DrizzleDeviceRepository implements DeviceRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async findByInstallId(userId: UserId, installId: string): Promise<Device | null> {
    return this.one('device.findByInstallId', userId, eq(devices.installId, installId));
  }

  async findById(userId: UserId, deviceId: string): Promise<Device | null> {
    return this.one('device.findById', userId, eq(devices.id, deviceId));
  }

  /**
   * One device of one user, by whatever else identifies it.
   *
   * The user is not a parameter of the caller's choosing: it is always in the predicate, because
   * the unique key of a device **is** `(user_id, install_id)`. A lookup that could be written
   * without it would be the one that hands one person's phone to another (D-10).
   */
  private async one(op: string, userId: UserId, matches: SQL): Promise<Device | null> {
    const rows = await runLogged(
      this.context.logger,
      op,
      this.context.db
        .select()
        .from(devices)
        .where(and(eq(devices.userId, userId.value), matches))
        .limit(1),
    );

    return rows[0] === undefined ? null : toEntity(rows[0]);
  }

  async findByUser(userId: UserId): Promise<readonly Device[]> {
    const rows = await runLogged(
      this.context.logger,
      'device.findByUser',
      this.context.db
        .select()
        .from(devices)
        .where(eq(devices.userId, userId.value))
        .orderBy(desc(devices.lastSeenAt)),
    );

    return rows.map(toEntity);
  }

  async findApprovedByUser(userId: UserId): Promise<readonly Device[]> {
    const rows = await runLogged(
      this.context.logger,
      'device.findApprovedByUser',
      this.context.db
        .select()
        .from(devices)
        .where(and(eq(devices.userId, userId.value), eq(devices.status, 'approved')))
        .orderBy(desc(devices.lastSeenAt)),
    );

    return rows.map(toEntity);
  }

  async insert(device: Device): Promise<boolean> {
    // The conflict target is the composite unique key, which *is* the identity of the record: the
    // same installation of another user still gets its own row (S-59), and a second registration of
    // this one that lost the race overwrites nothing — the caller refreshes the winner instead.
    const rows = await runLogged(
      this.context.logger,
      'device.insert',
      this.context.db
        .insert(devices)
        .values(toRow(device, this.context.clock.now()))
        .onConflictDoNothing({ target: [devices.userId, devices.installId] })
        .returning({ id: devices.id }),
    );

    return rows.length > 0;
  }

  async refresh(device: Device): Promise<Device | null> {
    const snapshot = device.snapshot();

    return this.updateOne(
      'device.refresh',
      device,
      {
        ...reportedColumns(snapshot),
        // Never backwards, whatever order two launches' requests land in (S-18).
        lastSeenAt: sql`greatest(${devices.lastSeenAt}, ${snapshot.lastSeenAt})`,
      },
      undefined,
    );
  }

  async approve(device: Device): Promise<Device | null> {
    const snapshot = device.snapshot();

    // Only a pending device becomes approved — a revoked one is refused by the statement, not
    // only by the entity that read it (S-10).
    return this.updateOne(
      'device.approve',
      device,
      { status: 'approved', approvedAt: snapshot.approvedAt },
      eq(devices.status, 'pending'),
    );
  }

  async revoke(device: Device): Promise<Device | null> {
    const snapshot = device.snapshot();

    return this.updateOne(
      'device.revoke',
      device,
      { status: 'revoked', revokedAt: snapshot.revokedAt },
      ne(devices.status, 'revoked'),
    );
  }

  async forgetPushToken(userId: UserId, deviceId: string, refusedToken: string): Promise<boolean> {
    return this.updateWhere(
      'device.forgetPushToken',
      { pushToken: null },
      and(
        eq(devices.userId, userId.value),
        eq(devices.id, deviceId),
        // Compare-and-clear: a token rotated in the meantime is not the one refused (S-07).
        eq(devices.pushToken, refusedToken),
      ),
    );
  }

  async touch(userId: UserId, installId: string, at: Date, windowMs: number): Promise<boolean> {
    return this.updateWhere(
      'device.touch',
      { lastSeenAt: sql`greatest(${devices.lastSeenAt}, ${at})` },
      and(
        eq(devices.userId, userId.value),
        eq(devices.installId, installId),
        ne(devices.status, 'revoked'),
        // One write per window, and only forward (D-02, S-16, S-18).
        lt(devices.lastSeenAt, new Date(at.getTime() - windowMs)),
      ),
    );
  }

  async recordPushDelivery(
    userId: UserId,
    deviceId: string,
    delivery: DevicePushDelivery,
  ): Promise<boolean> {
    return this.updateWhere(
      'device.recordPushDelivery',
      { lastPushAt: delivery.at, lastPushOutcome: delivery.outcome },
      and(
        eq(devices.userId, userId.value),
        eq(devices.id, deviceId),
        // A retry's outcome that lands after a newer one does not replace it.
        or(isNull(devices.lastPushAt), lte(devices.lastPushAt, delivery.at)),
      ),
    );
  }

  async relabel(device: Device): Promise<Device | null> {
    return this.updateOne('device.relabel', device, { label: device.snapshot().label }, undefined);
  }

  /**
   * One `UPDATE` of the columns in `set` on whatever `where` names — always scoped by user by the
   * caller — answering only whether a row matched.
   */
  private async updateWhere(
    op: string,
    set: PgUpdateSetSource<typeof devices>,
    where: SQL | undefined,
  ): Promise<boolean> {
    return (await this.update(op, set, where)).length > 0;
  }

  /**
   * One `UPDATE` of the columns in `set` on the row of `device`, and the row as it then stands.
   *
   * The row is named by user **and** id, as every lookup here is; `guard` is the extra condition a
   * transition starts from. `null` is "no row matched" — the guard refused, or the row is gone.
   */
  private async updateOne(
    op: string,
    device: Device,
    set: PgUpdateSetSource<typeof devices>,
    guard: SQL | undefined,
  ): Promise<Device | null> {
    const [row] = await this.update(
      op,
      set,
      and(eq(devices.userId, device.userId.value), eq(devices.id, device.id), guard),
    );

    return row === undefined ? null : toEntity(row);
  }

  /** The one `UPDATE … RETURNING` every write after the insert is, stamping `updated_at` here. */
  private update(
    op: string,
    set: PgUpdateSetSource<typeof devices>,
    where: SQL | undefined,
  ): Promise<(typeof devices.$inferSelect)[]> {
    const statement = this.context.db
      .update(devices)
      .set({ ...set, updatedAt: this.context.clock.now() })
      .where(where)
      .returning();

    return runLogged(this.context.logger, op, statement);
  }

  async findApprovedUnseenSince(seenBefore: Date): Promise<readonly Device[]> {
    // Every user's, on purpose: this is the sweep's question, never a request's. No index of its
    // own — the table holds a handful of rows per person and the sweep asks once an hour.
    const rows = await runLogged(
      this.context.logger,
      'device.findApprovedUnseenSince',
      this.context.db
        .select()
        .from(devices)
        .where(and(eq(devices.status, 'approved'), lt(devices.lastSeenAt, seenBefore))),
    );

    return rows.map(toEntity);
  }

  async deleteExpiredPending(registeredBefore: Date): Promise<readonly Device[]> {
    // `RETURNING` rather than select-then-delete: two statements would let a device be approved
    // between them, and the sweep would report having removed one that is now approved.
    const rows = await runLogged(
      this.context.logger,
      'device.deleteExpiredPending',
      this.context.db
        .delete(devices)
        .where(and(eq(devices.status, 'pending'), lt(devices.registeredAt, registeredBefore)))
        .returning(),
    );

    return rows.map(toEntity);
  }
}
