import { describe, expect, it } from 'vitest';

import { heldRows } from '@/features/devices/lib/stable-order';
import { aDevice } from '../../../../support/devices';

const a = aDevice({ id: 'a' });
const b = aDevice({ id: 'b' });
const c = aDevice({ id: 'c' });

/** The ids of the rows. */
function ids(rows: readonly { id: string }[]): string[] {
  return rows.map((row) => row.id);
}

describe('heldRows — plan 17, B-22, S-102', () => {
  it('is the sorted rows while no order was taken', () => {
    expect(heldRows([b, a], null)).toEqual({ rows: [b, a], arrivals: [] });
  });

  it('keeps the order taken, drops what left, and puts what arrived at the end', () => {
    const held = heldRows([c, b], ['a', 'b']);

    expect(ids(held.rows)).toEqual(['b', 'c']);
    expect(held.arrivals).toEqual(['c']);
  });

  it('shows a row that changed in its place, as it is now', () => {
    const renamed = { ...a, displayName: 'Renamed' };

    expect(heldRows([b, renamed], ['a', 'b']).rows).toEqual([renamed, b]);
  });
});
