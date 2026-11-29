import { describe, expect, it } from 'vitest';

import { amountOf, totalsOf, turnOf } from '@adapter/outbound/persistence/usage/usage-rows';
import type { TurnRow } from '@adapter/outbound/persistence/usage/usage-rows';

const ROW: TurnRow = {
  turn_id: 't1',
  user_id: 'auth|alice',
  session_id: 's1',
  engine: 'claude',
  conversation_id: 'c1',
  workspace_path: '/srv/app',
  completed_at: '2026-11-29T12:00:00.000Z',
  duration_ms: 10,
  duration_api_ms: null,
  num_turns: null,
  outcome: 'completed',
  cost_usd: '0.5',
  cost_basis: 'exact',
  engine_baseline: null,
  models: [
    {
      model: 'opus',
      canonical_model: null,
      tokens_input: 3,
      tokens_output: null,
      tokens_cache_read: null,
      tokens_cache_write: null,
      tokens_reasoning: null,
      web_searches: null,
      cost_usd: null,
      price_basis: null,
    },
  ],
};

describe('the rows of the usage tables — plan 16, B-08', () => {
  it('reads a turn, leaving absent the categories nobody reported', () => {
    const turn = turnOf(ROW);

    expect(turn.completedAt.toISOString()).toBe('2026-11-29T12:00:00.000Z');
    expect(turn.cost?.toDecimal(1)).toBe('0.5');
    expect(turn.models[0]).toEqual({
      model: 'opus',
      canonicalModel: null,
      tokens: { inputTokens: 3 },
      cost: null,
      priceBasis: null,
    });
  });

  it('falls back on a vocabulary value no CHECK would let in', () => {
    const turn = turnOf({
      ...ROW,
      outcome: 'error_max_turns',
      cost_basis: 'guess',
      models: [{ ...(ROW.models[0] as TurnRow['models'][number]), price_basis: 'cheap' }],
    });

    expect(turn.outcome).toBe('failed');
    expect(turn.costBasis).toBe('baselineUnknown');
    expect(turn.models[0]?.priceBasis).toBe('unknown');
  });

  it('reads sums, and a cost that does not read as zero', () => {
    const totals = totalsOf({
      turns: 2,
      known_cost_turns: 1,
      tokens_input: '5',
      tokens_output: null,
      tokens_cache_read: null,
      tokens_cache_write: null,
      tokens_reasoning: null,
      web_searches: '1',
      cost: 'not a number',
    });

    expect(totals).toMatchObject({
      turns: 2,
      knownCostTurns: 1,
      tokens: { inputTokens: 5, webSearches: 1 },
    });
    expect(totals.cost.isZero()).toBe(true);
    expect(amountOf(null)).toBeNull();
  });
});
