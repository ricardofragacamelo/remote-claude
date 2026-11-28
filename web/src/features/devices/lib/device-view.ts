import type { Device } from '../types/device';
import type { DeviceFilter, DeviceSort } from './devices-search';

/** The last day of a pending registration: from here on, the countdown is urgent (S-84). */
export const LAST_DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Why a notification would or would not arrive, in the six cases the screen explains (plan 17, D-05;
 * S-88) — read from what the server says (`pushConfigured`, `push`), never guessed here.
 */
export type PushDiagnosis =
  'ready' | 'noToken' | 'osDisabled' | 'tokenRejected' | 'failed' | 'notConfigured';

/** Whether `device` is shown under `filter` (plan 17, D-10: `active` is pending and approved). */
function inFilter(device: Device, filter: DeviceFilter): boolean {
  switch (filter) {
    case 'active':
      return device.status !== 'revoked';
    case 'pending':
    case 'approved':
    case 'revoked':
      return device.status === filter;
    case 'inactive':
      return device.status === 'approved' && device.inactive;
    case 'all':
      return true;
  }
}

/** Whether `device` answers the search text — by what it is shown as, the owner's label, the name it reports, its model. */
function matches(device: Device, q: string | undefined): boolean {
  if (q === undefined) {
    return true;
  }

  const needle = q.toLocaleLowerCase();

  return [device.displayName, device.label, device.reportedName, device.model].some(
    (field) => field?.toLocaleLowerCase().includes(needle) === true,
  );
}

/** Newest first, by an ISO instant. */
function byInstantDesc(a: string, b: string): number {
  return Date.parse(b) - Date.parse(a);
}

/** The order of `sort`, without the pinning of pending ones. */
function compare(sort: DeviceSort, locale: string): (a: Device, b: Device) => number {
  switch (sort) {
    case 'lastSeen':
      return (a, b) => byInstantDesc(a.lastSeenAt, b.lastSeenAt);
    case 'name':
      return (a, b) => a.displayName.localeCompare(b.displayName, locale);
    case 'registered':
      return (a, b) => byInstantDesc(a.registeredAt, b.registeredAt);
  }
}

/**
 * The rows the list shows: filtered by state and text, in the chosen order — and, in the default
 * order, the pending ones pinned to the top, since they are what somebody came to this screen for
 * (S-82, S-83). Filtered on the client: a person has few devices, and the search answers as it is
 * typed (B-17).
 */
export function devicesToShow(
  devices: readonly Device[],
  view: {
    readonly status: DeviceFilter;
    readonly q?: string | undefined;
    readonly sort: DeviceSort;
  },
  locale: string,
): readonly Device[] {
  const order = compare(view.sort, locale);
  const pinned = view.sort === 'lastSeen';

  return devices
    .filter((device) => inFilter(device, view.status) && matches(device, view.q))
    .sort((a, b) => {
      if (pinned && (a.status === 'pending') !== (b.status === 'pending')) {
        return a.status === 'pending' ? -1 : 1;
      }

      return order(a, b);
    });
}

/** The pending registration is in its last day, or past it on a clock ahead of the server's. */
export function isLastDay(device: Device, now: number): boolean {
  return (
    device.pendingExpiresAt !== null && Date.parse(device.pendingExpiresAt) - now <= LAST_DAY_MS
  );
}

/**
 * Which of the six cases a device is in. The server's own fault comes first — no phone can fix it —
 * then what the phone's system refuses, then no token — told apart when the provider turned the last
 * one down (it is forgotten on the spot; a new one from the app makes the case moot) —, and the last
 * delivery that failed.
 */
export function pushDiagnosis(device: Device, pushConfigured: boolean): PushDiagnosis {
  const outcome = device.push.lastDelivery?.outcome;

  if (!pushConfigured) {
    return 'notConfigured';
  }

  if (device.push.osPermission === 'denied') {
    return 'osDisabled';
  }

  if (!device.push.tokenPresent) {
    return outcome === 'tokenRejected' ? 'tokenRejected' : 'noToken';
  }

  return outcome === 'failed' || outcome === 'rejected' ? 'failed' : 'ready';
}

/** When a pending device stops waiting — never, for one the server gave no deadline. */
function expiryOf(device: Device): number {
  return device.pendingExpiresAt === null
    ? Number.POSITIVE_INFINITY
    : Date.parse(device.pendingExpiresAt);
}

/**
 * The devices waiting for approval, the soonest to expire first — one with no deadline last: "the
 * next one" is the one that would be lost first (plan 17, B-22, B-23).
 */
export function pendingByExpiry(devices: readonly Device[]): readonly Device[] {
  return devices
    .filter((device) => device.status === 'pending')
    .sort((a, b) => expiryOf(a) - expiryOf(b) || 0);
}
