import { z } from 'zod';

import { DEVICE_REGISTER_PAYLOAD_LIMITS } from '@remote-claude/contracts';
import type { DevicePayload } from '@remote-claude/contracts';

import { DEVICE_LOCALES, DEVICE_NOTIFICATION_PERMISSIONS, DEVICE_PLATFORMS } from '@domain/auth';
import type { Device } from '@domain/auth';

/**
 * What `POST /devices` is sent.
 *
 * It mirrors `packages/contracts/schema/commands/device-register.schema.json`, which is the shared
 * contract the app generates its Dart from. The schema is the source of truth for the **shape**;
 * this is the validation at the edge, and the two are checked against each other by the payload
 * type the generated package exports.
 */
export const registerDeviceSchema = z.object({
  installId: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  platform: z.enum(DEVICE_PLATFORMS),
  appVersion: z.string().min(1).max(50),
  /** Absent is normal: the device still watches sessions, it just gets no push (S-12). */
  pushToken: z.string().min(1).max(4096).optional(),
  /** Absent falls back to `en` in the domain, so it is optional here rather than defaulted. */
  locale: z.enum(DEVICE_LOCALES).optional(),
  /**
   * What the phone is and runs, and whether it may show a notification (plan 17, B-03). Optional,
   * because an app built before plan 17 sends none of them and still registers (S-01). The bounds
   * are the schema's own, read from the generated contract rather than written twice.
   *
   * Validated here and not yet stored: the columns arrive with B-06, and until then the use case
   * is not handed a value it would have nowhere to put.
   */
  model: z.string().min(1).max(DEVICE_REGISTER_PAYLOAD_LIMITS.model.maxLength).optional(),
  osVersion: z.string().min(1).max(DEVICE_REGISTER_PAYLOAD_LIMITS.osVersion.maxLength).optional(),
  notificationPermission: z.enum(DEVICE_NOTIFICATION_PERMISSIONS).optional(),
});

export type RegisterDeviceBody = z.infer<typeof registerDeviceSchema>;

/** The transport shape of a device. */
export function toDeviceDto(device: Device): DevicePayload {
  const snapshot = device.snapshot();

  return {
    id: snapshot.id,
    name: snapshot.name,
    platform: snapshot.platform,
    appVersion: snapshot.appVersion,
    locale: snapshot.locale.value,
    status: snapshot.status,
    pushEnabled: snapshot.pushToken !== null,
    registeredAt: snapshot.registeredAt.toISOString(),
    lastSeenAt: snapshot.lastSeenAt.toISOString(),
    approvedAt: snapshot.approvedAt?.toISOString() ?? null,
    revokedAt: snapshot.revokedAt?.toISOString() ?? null,
  };
}
