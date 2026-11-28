import { vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type { Device, DeviceHistoryPayload } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { api } from '@/shared/api/api';
import { listedEngines } from './engines';

/** A day, in milliseconds. */
export const DAY = 24 * 60 * 60 * 1_000;

/**
 * A device as `GET /devices` sends it (plan 17, B-09): pending, registered a day ago, with every
 * enriched field filled in — each spec overrides only what its scenario is about.
 */
export function aDevice(overrides: Partial<Device> = {}): Device {
  const now = Date.now();
  const registeredAt = new Date(now - DAY).toISOString();

  return {
    id: 'dev_1',
    name: 'SM-S918B',
    displayName: 'Pixel 8',
    label: null,
    reportedName: 'Pixel 8',
    model: 'Pixel 8',
    osVersion: 'Android 15',
    platform: 'android',
    appVersion: '0.0.2+2',
    locale: 'pt-BR',
    status: 'pending',
    verificationCode: 'K7M-2QX',
    connected: false,
    pushEnabled: true,
    registeredAt,
    lastSeenAt: registeredAt,
    approvedAt: null,
    revokedAt: null,
    pendingExpiresAt: new Date(now + 6 * DAY).toISOString(),
    inactive: false,
    push: { tokenPresent: true, osPermission: 'granted', lastDelivery: null },
    ...overrides,
  };
}

/** The same device, approved. */
export function anApprovedDevice(overrides: Partial<Device> = {}): Device {
  return aDevice({
    status: 'approved',
    approvedAt: new Date(Date.now() - DAY / 2).toISOString(),
    pendingExpiresAt: null,
    ...overrides,
  });
}

/** An empty history: the registration, and nothing answered. */
export function aHistory(overrides: Partial<DeviceHistoryPayload> = {}): DeviceHistoryPayload {
  return {
    events: [
      {
        id: 'evt_1',
        kind: 'device.registered',
        subjectId: 'dev_1',
        subjectLabel: 'Pixel 8',
        details: null,
        at: new Date(Date.now() - DAY).toISOString(),
      },
    ],
    answers: [],
    nextCursor: null,
    ...overrides,
  };
}

/** A failure shaped as `api.ts` hands one on. */
export function anError(
  code: string,
  messageKey: string,
  params: Readonly<Record<string, unknown>> = {},
): AppError {
  return new AppError(code, messageKey, 'trace-1', params);
}

/** What the backend of the devices screen answers, per path — each one in its own shape. */
export interface DevicesBackend {
  readonly devices?: readonly Device[];
  readonly pushConfigured?: boolean;

  /** `GET /devices` itself, when a spec wants it to fail or hang. */
  list?(): Promise<unknown>;

  /** `GET /devices/:id`; by default, the device of that id from `devices`, else `NOT_FOUND`. */
  device?(deviceId: string): Promise<unknown>;

  /** `GET /devices/:id/history`; by default, {@link aHistory}. */
  history?(deviceId: string, path: string): Promise<unknown>;
}

/** What the frame around the screen reads on its own, in its real shape — `undefined` for the rest. */
function frameAnswer(path: string): Promise<unknown> | undefined {
  if (path === '/workspaces/open-folders') return Promise.resolve({ folders: [] });
  const engines = listedEngines(path);
  return engines === undefined ? undefined : Promise.resolve(engines);
}

/** `GET /devices/:id`: the backend's own, else the listed device of that id, else `NOT_FOUND`. */
function deviceAnswer(backend: DevicesBackend, deviceId: string): Promise<unknown> {
  if (backend.device) return backend.device(deviceId);
  const found = (backend.devices ?? []).find((device) => device.id === deviceId);
  return found
    ? Promise.resolve(found)
    : Promise.reject(anError('NOT_FOUND', 'common.error.notFound'));
}

/** `GET /devices`: the backend's own, else the listed devices. */
function listAnswer(backend: DevicesBackend): Promise<unknown> {
  return (
    backend.list?.() ??
    Promise.resolve({
      devices: backend.devices ?? [],
      pushConfigured: backend.pushConfigured ?? true,
    })
  );
}

/** `GET /devices/:id/history`: the backend's own, else {@link aHistory}. */
function historyAnswer(backend: DevicesBackend, deviceId: string, path: string): Promise<unknown> {
  return backend.history?.(deviceId, path) ?? Promise.resolve(aHistory());
}

/** What the devices screen reads, by path — `undefined` for a path that is not one of its own. */
function devicesAnswer(backend: DevicesBackend, path: string): Promise<unknown> | undefined {
  if (path === '/devices') return listAnswer(backend);

  const history = /^\/devices\/([^/?]+)\/history/.exec(path);
  if (history) return historyAnswer(backend, decodeURIComponent(String(history[1])), path);

  const one = /^\/devices\/([^/?]+)$/.exec(path);
  return one ? deviceAnswer(backend, decodeURIComponent(String(one[1]))) : undefined;
}

/**
 * `api.get`, answering the devices screen by path — and the engines and the open folders the frame
 * around it reads on its own, in their real shapes: a wrong shape there turns into an error alert
 * that takes the focus under load. Anything else never answers.
 */
export function devicesBackend(backend: DevicesBackend = {}): MockInstance<typeof api.get> {
  return vi
    .spyOn(api, 'get')
    .mockImplementation(
      (path: string) =>
        frameAnswer(path) ?? devicesAnswer(backend, path) ?? new Promise(() => undefined),
    );
}

/** A backend whose devices change while a spec runs — a phone registering, a revocation landing. */
export interface ChangingDevices {
  /** What `GET /devices` and `GET /devices/:id` answer from now on. */
  set(devices: readonly Device[]): void;
  readonly backend: DevicesBackend;
}

/**
 * The devices backend, read from a list a spec can change: the list and each device answer what is
 * current at the moment they are asked — the next poll sees what a spec `set`.
 */
export function changingDevices(initial: readonly Device[]): ChangingDevices {
  let current = initial;

  return {
    set: (devices) => {
      current = devices;
    },
    backend: {
      list: () => Promise.resolve({ devices: current, pushConfigured: true }),
      device: (deviceId) => {
        const found = current.find((device) => device.id === deviceId);
        return found
          ? Promise.resolve(found)
          : Promise.reject(anError('NOT_FOUND', 'common.error.notFound'));
      },
    },
  };
}

/** `device`, revoked now. */
export function revokedNow(device: Device): Device {
  return {
    ...device,
    status: 'revoked',
    revokedAt: new Date().toISOString(),
    pendingExpiresAt: null,
  };
}
