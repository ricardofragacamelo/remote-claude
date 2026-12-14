import { describe, expect, it } from 'vitest';

import { searchIndex, searchText } from '@/shared/lib/search-text';

describe('a text parameter of a search', () => {
  it('keeps a string, trimmed', () => {
    expect(searchText('  pixel ')).toBe('pixel');
  });

  it('reads a number typed by hand as its digits', () => {
    expect(searchText(8)).toBe('8');
  });

  it.each([
    [''],
    ['   '],
    [Number.NaN],
    [Number.POSITIVE_INFINITY],
    [null],
    [undefined],
    [{}],
    [true],
  ])('answers nothing for %s', (value) => {
    expect(searchText(value)).toBeUndefined();
  });
});

describe('a place parameter of a search — plan 36, S-126', () => {
  it('keeps a whole number, zero included, as the router reads it or as typed', () => {
    expect(searchIndex(3)).toBe(3);
    expect(searchIndex(0)).toBe(0);
    expect(searchIndex(' 12 ')).toBe(12);
  });

  it.each([[-1], [1.5], ['x'], ['-2'], [''], [null], [undefined], [{}]])(
    'answers nothing for %s',
    (value) => {
      expect(searchIndex(value)).toBeUndefined();
    },
  );
});
