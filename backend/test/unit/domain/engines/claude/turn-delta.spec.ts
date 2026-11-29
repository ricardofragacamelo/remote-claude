import { describe, expect, it } from 'vitest';

import {
  baselineFromJson,
  baselineToJson,
  cumulativeUsageOf,
  NO_USAGE,
  turnDelta,
} from '@domain/engines/claude';
import type { TurnContext } from '@domain/engines/claude';

const OK: TurnContext = { isError: false, turnUsage: {}, firstAfterResume: false };

/** A `modelUsage` entry as the SDK writes it. */
function model(
  input: number,
  output: number,
  cost: number,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    inputTokens: input,
    outputTokens: output,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0,
    webSearchRequests: 0,
    costUSD: cost,
    costBasis: 'list',
    canonicalModel: 'claude-opus-5',
    ...extra,
  };
}

const usage = cumulativeUsageOf;

describe('turnDelta — plan 16, B-06', () => {
  it('is the difference of two running totals, model by model, in every count and in cost — S-08', () => {
    const before = usage({ opus: model(10, 20, 0.5) });
    const after = usage({ opus: model(15, 50, 0.75) });
    const delta = turnDelta(before, after, OK);

    expect(delta.basis).toBe('exact');
    expect(delta.models).toEqual([
      expect.objectContaining({
        model: 'opus',
        tokens: expect.objectContaining({ inputTokens: 5, outputTokens: 30 }),
      }),
    ]);
    expect(delta.cost?.toDecimal()).toBe('0.250000000');
    expect(delta.nextBaseline).toBe(after);
  });

  it('charges a turn that started again (/clear) the new total, never a negative — S-10', () => {
    const delta = turnDelta(
      usage({ opus: model(100, 200, 2) }),
      usage({ opus: model(5, 7, 0.1) }),
      OK,
    );

    expect(delta.basis).toBe('reset');
    expect(delta.cost?.toDecimal()).toBe('0.100000000');
    expect(delta.models[0]?.tokens.outputTokens).toBe(7);
  });

  it('resets too when a model of the last total is gone from this one', () => {
    const delta = turnDelta(
      usage({ opus: model(1, 1, 1), haiku: model(1, 1, 0.1) }),
      usage({ opus: model(2, 2, 1.5) }),
      OK,
    );
    expect(delta.basis).toBe('reset');
  });

  it('costs nothing for a crashed result that reports nothing, and keeps the baseline — S-11', () => {
    const before = usage({ opus: model(10, 20, 0.5) });
    const delta = turnDelta(before, usage({}), { ...OK, isError: true });

    expect(delta.basis).toBe('zeroed');
    expect(delta.cost?.isZero()).toBe(true);
    expect(delta.models).toEqual([]);
    expect(delta.nextBaseline).toBe(before);
    expect(
      turnDelta(null, usage({ opus: model(0, 0, 0) }), { ...OK, isError: true }).nextBaseline,
    ).toBe(NO_USAGE);
  });

  it('counts an error result that did cost something — it is not a crash', () => {
    const delta = turnDelta(NO_USAGE, usage({ opus: model(1, 2, 0.3) }), { ...OK, isError: true });
    expect(delta.basis).toBe('exact');
    expect(delta.cost?.toDecimal(1)).toBe('0.3');
  });

  it('gives the turn to the new model after a switch, and leaves out the one that did not move — S-12', () => {
    const before = usage({ opus: model(10, 20, 0.5) });
    const after = usage({ opus: model(10, 20, 0.5), sonnet: model(3, 4, 0.01) });
    const delta = turnDelta(before, after, OK);

    expect(delta.models.map((entry) => entry.model)).toEqual(['sonnet']);
  });

  it('enters a model new to the total — a subagent in Haiku — with all it used — S-13', () => {
    const delta = turnDelta(
      usage({ opus: model(1, 1, 0.1) }),
      usage({ opus: model(2, 2, 0.2), haiku: model(900, 18, 0.001) }),
      OK,
    );
    const haiku = delta.models.find((entry) => entry.model === 'haiku');

    expect(haiku?.tokens.inputTokens).toBe(900);
    expect(haiku?.cost?.toDecimal()).toBe('0.001000000');
  });

  it.each([
    ['negative', -1],
    ['NaN', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
  ])('makes a %s cost unknown, without an exception — S-15', (_label, cost) => {
    const delta = turnDelta(NO_USAGE, usage({ opus: model(1, 1, cost) }), OK);

    expect(delta.cost).toBeNull();
    expect(delta.models[0]?.cost).toBeNull();
  });

  it('defaults an absent costBasis to list and reads the rest of an old build — S-15', () => {
    const read = usage({
      opus: { inputTokens: 1, outputTokens: 2 },
      broken: 'not an object',
      odd: { inputTokens: -3, outputTokens: 1.5, costBasis: 'managed', canonicalModel: '' },
    });

    expect(read.get('opus')).toEqual({
      tokens: { inputTokens: 1, outputTokens: 2 },
      cost: null,
      priceBasis: 'list',
      canonicalModel: null,
    });
    expect(read.has('broken')).toBe(false);
    expect(read.get('odd')?.tokens).toEqual({});
    expect(read.get('odd')?.priceBasis).toBe('managed');
    expect(usage(null).size).toBe(0);
    expect(usage([1, 2]).size).toBe(0);
  });

  it('reads thinking as reasoning tokens and web searches as searches', () => {
    const read = usage({ opus: model(1, 1, 0.1, { thinkingTokens: 40, webSearchRequests: 2 }) });
    expect(read.get('opus')?.tokens).toEqual(
      expect.objectContaining({ reasoningTokens: 40, webSearches: 2 }),
    );
  });

  it('gives a turn of unknown baseline the tokens of its own usage and no cost — S-22', () => {
    const after = usage({ opus: model(500, 900, 4.2), haiku: model(10, 1, 0.01) });
    const delta = turnDelta(null, after, {
      ...OK,
      turnUsage: { inputTokens: 3, outputTokens: 40 },
    });

    expect(delta.basis).toBe('baselineUnknown');
    expect(delta.cost).toBeNull();
    expect(delta.models).toEqual([
      {
        model: 'opus',
        canonicalModel: 'claude-opus-5',
        tokens: { inputTokens: 3, outputTokens: 40 },
        cost: null,
        priceBasis: null,
      },
    ]);
    expect(delta.nextBaseline).toBe(after);
    expect(turnDelta(null, usage({}), OK).models).toEqual([]);
  });

  it('attributes an unknown baseline to a model even when no cost is readable', () => {
    const delta = turnDelta(null, usage({ a: { inputTokens: 1 }, b: { inputTokens: 2 } }), OK);
    expect(delta.models.map((entry) => entry.model)).toEqual(['a']);
  });

  it('distrusts the first turn after a resume that grew more than it used — spent elsewhere (D-02)', () => {
    const before = usage({ opus: model(10, 10, 1) });
    const after = usage({ opus: model(5_010, 9_010, 9) });
    const context = {
      ...OK,
      firstAfterResume: true,
      turnUsage: { inputTokens: 4, outputTokens: 6 },
    };

    expect(turnDelta(before, after, context).basis).toBe('baselineUnknown');
    expect(turnDelta(before, usage({ opus: model(14, 16, 1.2) }), context).basis).toBe('exact');
  });
});

describe('the engine baseline — plan 16, D-02', () => {
  it('goes to JSON and back as the same running total', () => {
    const total = usage({
      opus: model(10, 20, 0.5),
      haiku: { inputTokens: 1, costUSD: Number.NaN },
    });
    const back = baselineFromJson(JSON.parse(JSON.stringify(baselineToJson(total))));
    const opus = back?.get('opus');
    const haiku = back?.get('haiku');

    expect(opus?.cost?.toDecimal()).toBe('0.500000000');
    expect(opus?.tokens).toEqual(total.get('opus')?.tokens);
    expect(haiku?.cost).toBeNull();
    expect(haiku?.priceBasis).toBe('list');
  });

  it.each([
    ['nothing', null],
    ['another version', { v: 2, models: {} }],
    ['no models', { v: 1 }],
    ['a model that does not read', { v: 1, models: { opus: { costNanos: 'x' } } }],
    ['a model that is not an object', { v: 1, models: { opus: 3 } }],
  ])('refuses %s, so the next turn says its baseline is unknown', (_label, raw) => {
    expect(baselineFromJson(raw)).toBeNull();
  });

  it('keeps a managed price and drops a count that is not one', () => {
    const back = baselineFromJson({
      v: 1,
      models: {
        opus: {
          tokens: { inputTokens: 3, outputTokens: -1 },
          costNanos: '5',
          priceBasis: 'managed',
          canonicalModel: 7,
        },
      },
    });

    expect(back?.get('opus')).toEqual({
      tokens: { inputTokens: 3 },
      cost: expect.objectContaining({ nanos: 5n }),
      priceBasis: 'managed',
      canonicalModel: null,
    });
  });
});
