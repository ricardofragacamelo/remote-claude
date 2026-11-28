import { describe, expect, it } from 'vitest';

import { searchText } from '@/shared/lib/search-text';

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
