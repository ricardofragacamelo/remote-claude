import type { Device } from '../types/device';

/** The rows in a held order, and the devices that arrived after it was taken. */
export interface HeldRows {
  readonly rows: readonly Device[];

  /** Ids that were not on screen when the order was taken — shown at the end, announced. */
  readonly arrivals: readonly string[];
}

/**
 * The rows the list shows while somebody reads it (plan 17, B-22, S-102): the order taken when the
 * view last changed, kept — a device that left is gone, one that changed is changed in place —, and
 * what arrived since at the **end**, never above a row under the cursor. `held` `null` is no order
 * taken yet: the rows as sorted.
 */
export function heldRows(sorted: readonly Device[], held: readonly string[] | null): HeldRows {
  if (held === null) {
    return { rows: sorted, arrivals: [] };
  }

  const byId = new Map(sorted.map((device) => [device.id, device]));
  const known = new Set(held);
  const kept = held.flatMap((id) => {
    const device = byId.get(id);
    return device === undefined ? [] : [device];
  });
  const arrived = sorted.filter((device) => !known.has(device.id));

  return { rows: [...kept, ...arrived], arrivals: arrived.map((device) => device.id) };
}
