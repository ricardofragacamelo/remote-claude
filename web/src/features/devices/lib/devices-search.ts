/**
 * Which devices the list shows (plan 17, D-10): `active` — pending and approved — by default, so a
 * revoked phone is one click away and never in the way.
 */
export type DeviceFilter = 'active' | 'pending' | 'approved' | 'inactive' | 'revoked' | 'all';

/** How the list is ordered. `lastSeen` is the default, and the only one that pins pending first. */
export type DeviceSort = 'lastSeen' | 'name' | 'registered';

export const DEVICE_FILTERS: readonly DeviceFilter[] = [
  'active',
  'pending',
  'approved',
  'inactive',
  'revoked',
  'all',
];

export const DEVICE_SORTS: readonly DeviceSort[] = ['lastSeen', 'name', 'registered'];

/**
 * Everything the devices screen reads from the URL's search (plan 17, B-16): the filter, the
 * search text, the order, the device whose panel is open, and whether the approval of that device
 * is being asked — so a link reproduces the screen, the back button works, and a fresh sign-in
 * comes back to the same question (S-140).
 *
 * Every optional field also accepts `undefined` explicitly: the router merges a route's search into
 * what the URL carries by `Object.assign`, and only an explicit `undefined` discards an invalid value
 * underneath (the same reason `RulesSearch` spells them out).
 */
export interface DevicesSearch {
  readonly status: DeviceFilter;
  readonly q?: string | undefined;
  readonly sort: DeviceSort;
  readonly device?: string | undefined;

  /** The approval dialog of `device` is open. Meaningless — and ignored — without a `device`. */
  readonly approve?: true | undefined;
}

export const DEFAULT_DEVICES_SEARCH: DevicesSearch = { status: 'active', sort: 'lastSeen' };

/**
 * A non-blank string, trimmed — `undefined` for anything else. A number counts as its digits: the
 * router reads `?q=8` typed by hand as the number 8, and "8" is a fine thing to search for.
 */
function text(value: unknown): string | undefined {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;

  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : undefined;
}

/** One of `allowed` — `undefined` for anything else. */
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/**
 * The search, read from whatever the URL carries — field by field, each invalid one falling back to
 * its default, never an error the person did not cause by clicking (S-78).
 */
export function readDevicesSearch(search: Readonly<Record<string, unknown>>): DevicesSearch {
  const device = text(search['device']);

  return {
    status: oneOf(search['status'], DEVICE_FILTERS) ?? DEFAULT_DEVICES_SEARCH.status,
    q: text(search['q']),
    sort: oneOf(search['sort'], DEVICE_SORTS) ?? DEFAULT_DEVICES_SEARCH.sort,
    device,
    approve: device !== undefined && search['approve'] === true ? true : undefined,
  };
}
