/**
 * What a turn used, in the canonical categories of the `usage` of plan 28 (D-17) — each optional:
 * a category the engine does not report is **absent**, never zero. A zero is a count; an absence
 * is "this engine does not say", and the screen tells them apart.
 */
export interface TokenCounts {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly cacheReadTokens?: number;
  readonly cacheWriteTokens?: number;
  readonly reasoningTokens?: number;
  readonly webSearches?: number;
}

/** The categories, in the order every table and export lists them. */
export const TOKEN_CATEGORIES = [
  'inputTokens',
  'outputTokens',
  'cacheReadTokens',
  'cacheWriteTokens',
  'reasoningTokens',
  'webSearches',
] as const satisfies readonly (keyof TokenCounts)[];

export type TokenCategory = (typeof TOKEN_CATEGORIES)[number];

/** Whether [value] is a count: a whole number, zero or more. */
export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * [a] and [b] added category by category. A category absent from both stays absent; present in
 * either, it is the sum of what is present.
 */
export function addCounts(a: TokenCounts, b: TokenCounts): TokenCounts {
  const sum: Partial<Record<TokenCategory, number>> = {};

  for (const category of TOKEN_CATEGORIES) {
    const left = a[category];
    const right = b[category];

    if (left !== undefined || right !== undefined) {
      sum[category] = (left ?? 0) + (right ?? 0);
    }
  }

  return sum;
}

/** Every token of [counts] — input, output and both sides of the cache; searches are not tokens. */
export function totalTokens(counts: TokenCounts): number {
  return (
    (counts.inputTokens ?? 0) +
    (counts.outputTokens ?? 0) +
    (counts.cacheReadTokens ?? 0) +
    (counts.cacheWriteTokens ?? 0)
  );
}

/**
 * The share of input read from the cache: cache read ÷ (input + cache read + cache write) — `null`
 * when there was no input at all, never a division by zero (S-45).
 */
export function cacheHitRatio(counts: TokenCounts): number | null {
  const read = counts.cacheReadTokens ?? 0;
  const all = (counts.inputTokens ?? 0) + read + (counts.cacheWriteTokens ?? 0);
  return all === 0 ? null : read / all;
}
