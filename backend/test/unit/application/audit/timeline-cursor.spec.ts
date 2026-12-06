import { describe, expect, it } from 'vitest';

import {
  decodeHead,
  decodeTimelineCursor,
  encodeHead,
  encodeTimelineCursor,
} from '@application/audit';
import type { TimelineCursor } from '@application/audit';

const both = { invocations: true, events: true };
const cursor: TimelineCursor = {
  sort: 'duration',
  order: 'asc',
  types: both,
  ceiling: { entries: 120, events: 40 },
  invocations: { phase: 'keyed', key: '1200', seq: 88 },
  events: 'done',
};

/** The composite cursor and its snapshot — plan 14, D-03, D-11. */
describe('the timeline cursor', () => {
  it('goes there and back as an opaque string', () => {
    const text = encodeTimelineCursor(cursor);

    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeTimelineCursor(text, { sort: 'duration', order: 'asc', types: both })).toEqual(
      cursor,
    );
  });

  it('a cursor of another sort, order or set of types is refused — S-157', () => {
    const text = encodeTimelineCursor(cursor);

    expect(decodeTimelineCursor(text, { sort: 'moment', order: 'asc', types: both })).toBe(
      'otherSort',
    );
    expect(decodeTimelineCursor(text, { sort: 'duration', order: 'desc', types: both })).toBe(
      'otherSort',
    );
    expect(
      decodeTimelineCursor(text, {
        sort: 'duration',
        order: 'asc',
        types: { invocations: true, events: false },
      }),
    ).toBe('otherSort');
  });

  it('a half that does not decode is malformed, whatever the other half says — S-48', () => {
    const tampered = Buffer.from(
      JSON.stringify({ v: 1, ...cursor, events: 'garbage' }),
      'utf8',
    ).toString('base64url');

    expect(decodeTimelineCursor(tampered, { sort: 'duration', order: 'asc', types: both })).toBe(
      'malformed',
    );
    expect(decodeTimelineCursor('%%%', { sort: 'duration', order: 'asc', types: both })).toBe(
      'malformed',
    );
    expect(
      decodeTimelineCursor(Buffer.from('not json').toString('base64url'), {
        sort: 'duration',
        order: 'asc',
        types: both,
      }),
    ).toBe('malformed');
  });

  it('the head goes there and back, and anything else is not one', () => {
    expect(decodeHead(encodeHead({ entries: 4120, events: 380 }))).toEqual({
      entries: 4120,
      events: 380,
    });
    expect(decodeHead('a.x.1')).toBeNull();
    expect(decodeHead('4120.380')).toBeNull();
  });
});
