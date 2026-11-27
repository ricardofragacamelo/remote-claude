import {
  Device,
  DeviceLocale,
  UserId,
  isDeviceNotificationPermission,
  isDevicePlatform,
  isDevicePushOutcome,
  isDeviceStatus,
} from '@domain/auth';
import type {
  DeviceNotificationPermission,
  DevicePushDelivery,
  DeviceSnapshot,
} from '@domain/auth';
import type { devices } from '@infra/database/schema';

type DeviceRow = typeof devices.$inferSelect;
type DeviceInsert = typeof devices.$inferInsert;

/**
 * A value the table's CHECK constraint says cannot be there, and which is.
 *
 * It is thrown rather than defaulted: a row whose status the code does not understand is a schema
 * ahead of this build, and guessing which of the three it meant is how a revoked device comes back
 * as pending.
 */
export class UnreadableDeviceRowError extends Error {
  constructor(column: string, value: string) {
    super(`devices.${column} holds ${JSON.stringify(value)}, which this build does not know`);
    this.name = 'UnreadableDeviceRowError';
  }
}

/** Translation between the table and the entity. The two change for different reasons. */
export function toEntity(row: DeviceRow): Device {
  if (!isDeviceStatus(row.status)) {
    throw new UnreadableDeviceRowError('status', row.status);
  }
  if (!isDevicePlatform(row.platform)) {
    throw new UnreadableDeviceRowError('platform', row.platform);
  }

  return Device.restore({
    id: row.id,
    userId: UserId.create(row.userId),
    installId: row.installId,
    name: row.name,
    label: row.label,
    platform: row.platform,
    appVersion: row.appVersion,
    pushToken: row.pushToken,
    locale: DeviceLocale.create(row.locale),
    model: row.model,
    osVersion: row.osVersion,
    notificationPermission: permissionOf(row.notificationPermission),
    status: row.status,
    registeredAt: row.registeredAt,
    lastSeenAt: row.lastSeenAt,
    approvedAt: row.approvedAt,
    revokedAt: row.revokedAt,
    lastPush: lastPushOf(row),
  });
}

/**
 * The permission the app reported, or `null` when it said nothing.
 *
 * Unlike the status, a word this build does not know reads as `null` — "the app did not say" —
 * rather than failing the whole device: a newer app reporting a fifth state must not take the phone
 * out of its owner's list.
 */
function permissionOf(value: string | null): DeviceNotificationPermission | null {
  return value !== null && isDeviceNotificationPermission(value) ? value : null;
}

/** The last push, when both halves are there and the outcome is one this build knows. */
function lastPushOf(row: DeviceRow): DevicePushDelivery | null {
  const outcome = row.lastPushOutcome;

  return row.lastPushAt === null || outcome === null || !isDevicePushOutcome(outcome)
    ? null
    : { at: row.lastPushAt, outcome };
}

/**
 * The columns of what the app **reports** about itself — every one a registration writes, and only
 * those: never the status, the owner's label, nor the last push (plan 17, B-05).
 */
export function reportedColumns(snapshot: DeviceSnapshot) {
  return {
    name: snapshot.name,
    platform: snapshot.platform,
    appVersion: snapshot.appVersion,
    pushToken: snapshot.pushToken,
    locale: snapshot.locale.value,
    model: snapshot.model,
    osVersion: snapshot.osVersion,
    notificationPermission: snapshot.notificationPermission,
  } satisfies Partial<DeviceInsert>;
}

/**
 * The row a **new** device is inserted as. `updatedAt` is set here, never left to a trigger.
 *
 * Only the insert writes a whole row. Every later write is an `UPDATE` of its own columns, so no
 * write carries back a status it read (plan 17, B-05).
 */
export function toRow(device: Device, now: Date): DeviceInsert {
  const snapshot = device.snapshot();

  return {
    id: snapshot.id,
    userId: snapshot.userId.value,
    installId: snapshot.installId,
    ...reportedColumns(snapshot),
    label: snapshot.label,
    status: snapshot.status,
    registeredAt: snapshot.registeredAt,
    lastSeenAt: snapshot.lastSeenAt,
    approvedAt: snapshot.approvedAt,
    revokedAt: snapshot.revokedAt,
    lastPushAt: snapshot.lastPush?.at ?? null,
    lastPushOutcome: snapshot.lastPush?.outcome ?? null,
    updatedAt: now,
  };
}
