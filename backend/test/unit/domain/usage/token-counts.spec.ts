import { describe, expect, it } from 'vitest';

import { addCounts, cacheHitRatio, isCount, totalTokens } from '@domain/usage';

describe('TokenCounts — plan 16, B-06', () => {
  it('adds what is present, and leaves absent what is absent in both', () => {
    expect(
      addCounts({ inputTokens: 1, outputTokens: 2 }, { inputTokens: 3, reasoningTokens: 4 }),
    ).toEqual({
      inputTokens: 4,
      outputTokens: 2,
      reasoningTokens: 4,
    });
    expect(addCounts({}, {})).toEqual({});
  });

  it('counts every token, and not the searches', () => {
    expect(
      totalTokens({
        inputTokens: 1,
        outputTokens: 2,
        cacheReadTokens: 3,
        cacheWriteTokens: 4,
        webSearches: 9,
      }),
    ).toBe(10);
    expect(totalTokens({})).toBe(0);
  });

  it('is cache read over all the input — and null with no input, never a division by zero — S-45', () => {
    expect(cacheHitRatio({ inputTokens: 10, cacheReadTokens: 80, cacheWriteTokens: 10 })).toBe(0.8);
    expect(cacheHitRatio({ outputTokens: 5 })).toBeNull();
    expect(cacheHitRatio({})).toBeNull();
  });

  it.each([
    [0, true],
    [12, true],
    [-1, false],
    [1.5, false],
    ['3', false],
  ])('tells %s is a count: %s', (value, expected) => {
    expect(isCount(value)).toBe(expected);
  });
});
