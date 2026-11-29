import { describe, expect, it } from 'vitest';

import { cumulativeUsageOf, NO_USAGE, turnDelta } from '@domain/engines/claude';
import type { ModelCumulative } from '@domain/engines/claude';
import { UsdAmount } from '@domain/usage';
import { loadFixture } from '../../../../../fakes/agent-sdk/fixture';

/** Every `result` of a recorded run, in order. */
function resultsOf(name: string): readonly Record<string, unknown>[] {
  return loadFixture(name).messages.filter(
    (message) => message.type === 'result',
  ) as unknown as readonly Record<string, unknown>[];
}

/** The `result`s of a run that has at least two of them, as a pair. */
function twoResultsOf(name: string): readonly [Record<string, unknown>, Record<string, unknown>] {
  const [first, second] = resultsOf(name);
  if (first === undefined || second === undefined) {
    throw new Error(`${name} has fewer than two results`);
  }
  return [first, second];
}

/** A model's running cost in nano-dollars, zero when unknown. */
const nanosOf = (model: ModelCumulative | undefined): bigint => model?.cost?.nanos ?? 0n;

/** A model's running output tokens, zero when absent. */
const outputOf = (model: ModelCumulative | undefined): number => model?.tokens.outputTokens ?? 0;

/**
 * What the `result` of the SDK says about money, read off real recordings (plan 16, B-02, S-07,
 * D-17). If a release of the SDK changes the semantics this whole plan rests on — a running total
 * per `query()`, not a turn's own figure — this is the test that breaks first, before a wrong cent
 * is written to any aggregate.
 */
describe('the cost semantics of the SDK, measured — plan 16, S-07', () => {
  it('reports total_cost_usd and modelUsage as running totals of the query(), not per turn', () => {
    const [first, second] = twoResultsOf('effort-turn');
    const before = cumulativeUsageOf(first['modelUsage']);
    const after = cumulativeUsageOf(second['modelUsage']);

    expect(Number(second['total_cost_usd'])).toBeGreaterThan(Number(first['total_cost_usd']));

    for (const [model, cumulative] of before.entries()) {
      expect(after.has(model), model).toBe(true);
      expect(nanosOf(after.get(model))).toBeGreaterThanOrEqual(nanosOf(cumulative));
      expect(outputOf(after.get(model))).toBeGreaterThanOrEqual(outputOf(cumulative));
    }
  });

  it('makes total_cost_usd the sum of the costs of modelUsage, to the micro-dollar (D-01)', () => {
    for (const name of ['effort-turn', 'compact-turn', 'task-subagent-turn']) {
      for (const result of resultsOf(name)) {
        const total = UsdAmount.fromFloat(Number(result['total_cost_usd']));
        const sum = [...cumulativeUsageOf(result['modelUsage']).values()].reduce(
          (acc, model) => acc.plus(model.cost ?? UsdAmount.ZERO),
          UsdAmount.ZERO,
        );
        const gap = Number((total?.nanos ?? 0n) - sum.nanos);
        expect(Math.abs(gap), name).toBeLessThanOrEqual(1_000);
      }
    }
  });

  it('keeps usage per turn and of the main loop only — the subagent is in modelUsage alone', () => {
    const [result] = resultsOf('task-subagent-turn');
    const usage = result?.['usage'] as { output_tokens: number };
    const models = cumulativeUsageOf(result?.['modelUsage']);
    const outputOfAll = [...models.values()].reduce(
      (sum, model) => sum + (model.tokens.outputTokens ?? 0),
      0,
    );

    expect(models.size).toBeGreaterThan(1);
    expect(usage.output_tokens).toBeLessThan(outputOfAll);
  });

  it('turns the second result of a query() into what that turn alone cost — S-20, at the source', () => {
    const [first, second] = twoResultsOf('effort-turn');
    const context = { isError: false, turnUsage: {}, firstAfterResume: false };
    const one = turnDelta(NO_USAGE, cumulativeUsageOf(first['modelUsage']), context);
    const two = turnDelta(one.nextBaseline, cumulativeUsageOf(second['modelUsage']), context);
    const firstTotal = UsdAmount.fromFloat(Number(first['total_cost_usd']));
    const secondTotal = UsdAmount.fromFloat(Number(second['total_cost_usd']));

    expect(two.basis).toBe('exact');
    expect(two.cost?.nanos).toBe((secondTotal?.nanos ?? 0n) - (firstTotal?.nanos ?? 0n));
    // The subagent's model did not move in the second turn, so it is not part of it (S-12).
    expect(two.models.map((model) => model.model)).toEqual(['claude-opus-5[1m]']);
  });
});
