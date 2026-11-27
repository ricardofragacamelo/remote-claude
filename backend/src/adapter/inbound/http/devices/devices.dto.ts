import { z } from 'zod';

import { DEVICE_REGISTER_PAYLOAD_LIMITS } from '@remote-claude/contracts';
import type {
  DeviceListPayload,
  DevicePayload,
  DeviceRevocationsPayload,
} from '@remote-claude/contracts';

import { DEVICE_REVOCATION_BATCH_LIMIT } from '@application/auth';
import type { DeviceOverview, DeviceRevocationResult, DeviceView } from '@application/auth';
import {
  DEVICE_LABEL_MAX_LENGTH,
  DEVICE_LOCALES,
  DEVICE_NOTIFICATION_PERMISSIONS,
  DEVICE_PLATFORMS,
} from '@domain/auth';
import { toErrorEnvelope } from '@shared/errors/error-catalogue';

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
   */
  model: z.string().min(1).max(DEVICE_REGISTER_PAYLOAD_LIMITS.model.maxLength).optional(),
  osVersion: z.string().min(1).max(DEVICE_REGISTER_PAYLOAD_LIMITS.osVersion.maxLength).optional(),
  notificationPermission: z.enum(DEVICE_NOTIFICATION_PERMISSIONS).optional(),
});

export type RegisterDeviceBody = z.infer<typeof registerDeviceSchema>;

/**
 * What `PATCH /devices/:deviceId` is sent (plan 17, B-10): the owner's label, or `null` to take it
 * away. Trimmed, 1 to 60 characters, no control character — the same rule the domain holds, checked
 * here first so a bad form is a `400` with the field named, before anything is read.
 */
export const renameDeviceSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1)
      .refine((value) => [...value].length <= DEVICE_LABEL_MAX_LENGTH, { message: 'tooLong' })
      .refine((value) => !/\p{Cc}/u.test(value), { message: 'controlCharacter' })
      .nullable(),
  })
  .strict();

export type RenameDeviceBody = z.infer<typeof renameDeviceSchema>;

/**
 * What `POST /devices/revocations` is sent (plan 17, B-11): from 1 to 50 ids. Refused whole when it
 * is not — before a single device is revoked — so a batch is never half-checked (S-42).
 */
export const revokeDevicesSchema = z
  .object({
    deviceIds: z.array(z.string().min(1).max(200)).min(1).max(DEVICE_REVOCATION_BATCH_LIMIT),
  })
  .strict();

export type RevokeDevicesBody = z.infer<typeof revokeDevicesSchema>;

/**
 * The answer of a batch: one item per id, and an error envelope — `code`, `messageKey`, `params`,
 * exactly as a whole response would carry it — on the ones that were not taken out.
 */
export function toDeviceRevocationsDto(
  results: readonly DeviceRevocationResult[],
): DeviceRevocationsPayload {
  return {
    results: results.map((result) => {
      if (result.error === null) {
        return { deviceId: result.deviceId, outcome: result.outcome };
      }

      // The trace is the whole response's — in its log lines — never repeated in an item.
      const { code, messageKey, params } = toErrorEnvelope(result.error, '').error;

      return {
        deviceId: result.deviceId,
        outcome: result.outcome,
        error: params === undefined ? { code, messageKey } : { code, messageKey, params },
      };
    }),
  };
}

/**
 * The transport shape of a device (plan 17, B-09).
 *
 * What never crosses is as much the contract as what does: the push token, not even its tail, and
 * the installation id whole — the verification code is derived from it and is none of it (S-30).
 * `name` and `pushEnabled` repeat `reportedName` and `push.tokenPresent` because the app already
 * published reads them as required.
 */
export function toDeviceDto(view: DeviceView): DevicePayload {
  const snapshot = view.device.snapshot();
  const tokenPresent = snapshot.pushToken !== null;

  return {
    id: snapshot.id,
    name: snapshot.name,
    displayName: view.device.displayName,
    label: snapshot.label,
    reportedName: snapshot.name,
    model: snapshot.model,
    osVersion: snapshot.osVersion,
    platform: snapshot.platform,
    appVersion: snapshot.appVersion,
    locale: snapshot.locale.value,
    status: snapshot.status,
    verificationCode: view.verificationCode,
    connected: view.connected,
    pushEnabled: tokenPresent,
    registeredAt: snapshot.registeredAt.toISOString(),
    lastSeenAt: snapshot.lastSeenAt.toISOString(),
    approvedAt: snapshot.approvedAt?.toISOString() ?? null,
    revokedAt: snapshot.revokedAt?.toISOString() ?? null,
    pendingExpiresAt: view.pendingExpiresAt?.toISOString() ?? null,
    inactive: view.inactive,
    push: {
      tokenPresent,
      osPermission: snapshot.notificationPermission,
      lastDelivery:
        snapshot.lastPush === null
          ? null
          : { at: snapshot.lastPush.at.toISOString(), outcome: snapshot.lastPush.outcome },
    },
  };
}

/** The transport shape of a user's devices, and whether a push can go out at all. */
export function toDeviceListDto(overview: DeviceOverview): DeviceListPayload {
  return { devices: overview.devices.map(toDeviceDto), pushConfigured: overview.pushConfigured };
}
