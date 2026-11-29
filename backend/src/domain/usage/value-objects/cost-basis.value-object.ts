/**
 * How far the cost of a turn is to be trusted (plan 16, D-02) — said in a sentence by the screen,
 * next to the turn (S-78):
 *
 * - `exact` — the difference between two running totals the engine reported;
 * - `reset` — the running total started again (`/clear`), and the turn is charged the new total;
 * - `zeroed` — the engine reported nothing for a crashed turn, and it costs nothing;
 * - `baselineUnknown` — the first turn of a conversation continued here with nothing to subtract
 *   from: its tokens are known, its cost is not.
 */
export const COST_BASES = ['exact', 'reset', 'zeroed', 'baselineUnknown'] as const;

export type CostBasis = (typeof COST_BASES)[number];

/**
 * What price the engine used for a model (plan 16, D-01): the list price, a price contracted for
 * the account (`managed`), or a guess (`unknown`). The cost is an estimate, never an invoice.
 */
export const PRICE_BASES = ['list', 'managed', 'unknown'] as const;

export type PriceBasis = (typeof PRICE_BASES)[number];

/** How a turn ended, in the canonical names of plan 27 — never the engine's own subtype. */
export const TURN_OUTCOMES = [
  'completed',
  'failed',
  'limitReached',
  'budgetExceeded',
  'cancelled',
] as const;

export type TurnOutcome = (typeof TURN_OUTCOMES)[number];
