import { isDeviceListPayload } from '@remote-claude/contracts';
import type {
  DeviceHistoryPayload,
  DevicePayload,
  DeviceRevocationsPayload,
  DeviceTestPushPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import type {
  Device,
  DeviceHistoryPage,
  DeviceRevocation,
  DeviceRoster,
  TestPushReceipt,
} from '../types/device';

/** The path of one device — its id escaped, whatever a link put in it. */
function devicePath(deviceId: string): string {
  return `/devices/${encodeURIComponent(deviceId)}`;
}

/**
 * The devices of this user, and whether the server can push at all.
 *
 * A service knows the endpoint, its shape and how to read the answer — and nothing about React or
 * about when it should be called.
 *
 * @throws {import('@/shared/api/errors').AppError} never a raw `Response`
 */
export async function fetchDevices(): Promise<DeviceRoster> {
  const payload = await api.get<unknown>('/devices');

  // Read on every screen now — the pending badge of the navigation polls it (plan 17, B-22) — so an
  // answer that is not the list becomes the unexpected error, never a crash of the frame.
  if (!isDeviceListPayload(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'devices-list-shape');
  }

  return { devices: payload.devices, pushConfigured: payload.pushConfigured };
}

/**
 * One device, in the same shape as an entry of the list.
 *
 * @throws {import('@/shared/api/errors').AppError} `NOT_FOUND` for an id that is not one of this
 *   user's — or a pending one past its deadline, which the server no longer has
 */
export async function fetchDevice(deviceId: string): Promise<Device> {
  return api.get<DevicePayload>(devicePath(deviceId));
}

/**
 * What the trail knows about one device: every fact, and one page of the answers given from it —
 * the first for `null`, the next ones by the cursor the previous page handed out.
 */
export async function fetchDeviceHistory(
  deviceId: string,
  cursor: string | null,
): Promise<DeviceHistoryPage> {
  const query = cursor === null ? '' : `?cursor=${encodeURIComponent(cursor)}`;

  return api.get<DeviceHistoryPayload>(`${devicePath(deviceId)}/history${query}`);
}

/**
 * Lets a device decide.
 *
 * The browser is the only client that may call this, and it is the browser's **not** sending the
 * installation header that makes it so — see the backend's `CallingDevice`. It needs a recent
 * sign-in (plan 17, D-12): an older one is refused with `STEP_UP_REQUIRED`, and the device stays
 * pending.
 */
export async function approveDevice(deviceId: string): Promise<Device> {
  return api.post<DevicePayload>(`${devicePath(deviceId)}/approval`, {});
}

/**
 * Revokes — or refuses, for a pending one — each of `deviceIds`, **per item** (plan 17, D-07): the
 * answer says what happened to each, and what was revoked stays revoked even when one after it
 * failed. `200` and `207` are both answers here; only a refusal of the whole request (`400`) throws.
 *
 * At most {@link REVOCATION_BATCH_LIMIT} ids per call — the server's ceiling.
 */
export async function revokeDevices(
  deviceIds: readonly string[],
): Promise<readonly DeviceRevocation[]> {
  const payload = await api.post<DeviceRevocationsPayload>('/devices/revocations', { deviceIds });

  return payload.results;
}

/** The most ids `POST /devices/revocations` takes in one request (plan 17, D-07). */
export const REVOCATION_BATCH_LIMIT = 50;

/**
 * Names the device as its owner wants it shown — or, with `null`, goes back to the name the app
 * reports (plan 17, D-03). The server trims; 1 to 60 characters after it.
 *
 * @throws {import('@/shared/api/errors').AppError} `INVALID_INPUT` for a label it refuses, `NOT_FOUND`
 */
export async function renameDevice(deviceId: string, label: string | null): Promise<Device> {
  return api.patch<DevicePayload>(devicePath(deviceId), { label });
}

/**
 * Sends one test notification to the device and waits for the provider's first answer (plan 17,
 * D-06). Only a delivery answers; every other outcome is thrown as its `AppError` —
 * `DEVICE_NOT_REACHABLE`, `PUSH_PROVIDER_FAILED`, `SERVICE_UNAVAILABLE`, `RATE_LIMITED`.
 */
export async function sendTestPush(deviceId: string): Promise<TestPushReceipt> {
  return api.post<DeviceTestPushPayload>(`${devicePath(deviceId)}/test-push`, {});
}
