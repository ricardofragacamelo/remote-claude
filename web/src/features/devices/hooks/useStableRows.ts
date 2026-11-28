import { useCallback, useState } from 'react';

import { heldRows } from '../lib/stable-order';
import type { HeldRows } from '../lib/stable-order';
import type { Device } from '../types/device';

/** The rows on screen, in a held order, and the way to sort the arrivals in. */
export interface StableRows extends HeldRows {
  /** Puts every row, arrivals included, in the order chosen — the person asked for it. */
  settle(): void;
}

/** The order taken, and the view it was taken for. */
interface Held {
  readonly view: string;
  readonly ids: readonly string[];
}

/**
 * Keeps the list still while it is read (plan 17, B-22, S-102): the order is taken when the view
 * changes — a filter, the search, the sort, the first answer — and kept across the polls; a device
 * registered meanwhile comes in at the end, announced, until the person sorts it in.
 *
 * @param sorted the rows as the view orders them now
 * @param view what the view is — the order is taken again whenever it changes
 * @param ready whether the list was read: no order is taken from a list still loading
 */
export function useStableRows(sorted: readonly Device[], view: string, ready: boolean): StableRows {
  const [held, setHeld] = useState<Held | null>(null);
  const stale = held === null || held.view !== view;

  // Taken during the render, not in an effect: an effect would draw the arrivals once before it ran.
  if (ready && stale) {
    setHeld({ view, ids: sorted.map((device) => device.id) });
  }

  const settle = useCallback(() => {
    setHeld({ view, ids: sorted.map((device) => device.id) });
  }, [view, sorted]);

  return { ...heldRows(sorted, stale ? null : held.ids), settle };
}
