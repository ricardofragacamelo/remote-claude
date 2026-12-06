import { describe, expect, it } from 'vitest';

import { isUlid, ulidInstant } from '@domain/audit';

/** The instant of a ULID — what tells 410 from 404 (plan 14, D-07). */
describe('ulidInstant', () => {
  it('reads the milliseconds of the first ten characters', () => {
    // 01ARZ3NDEK is 1469922850259 ms — the example of the ULID specification.
    expect(ulidInstant('01ARZ3NDEKTSV4RRFFQ69G5FAV')).toEqual(new Date(1_469_922_850_259));
  });

  it('answers null for what is not a ULID', () => {
    expect(ulidInstant('not-a-ulid')).toBeNull();
    expect(ulidInstant('01ARZ3NDEKTSV4RRFFQ69G5FAI')).toBeNull();
    expect(isUlid('01ARZ3NDEKTSV4RRFFQ69G5FAV')).toBe(true);
    expect(isUlid('01arz3ndektsv4rrffq69g5fav')).toBe(false);
  });
});
