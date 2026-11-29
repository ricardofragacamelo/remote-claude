import { describe, expect, it } from 'vitest';

import { chartOf, labelStep, legendOf, metricOf } from '@/features/usage/lib/usage-chart';
import {
  barLabel,
  chartSummary,
  chartValue,
  seriesName,
} from '@/features/usage/lib/usage-chart-text';
import { aSeries, ZERO } from '../../../../support/usage';
import { translator } from '../../../../support/render';

const t = translator('en') as never;
const context = { metric: 'cost' as const, granularity: 'day' as const, locale: 'en', t };

describe('the model of the chart — plan 16, B-16', () => {
  it('gives the top models the first tokens in their order, and "others" always the last — S-71', () => {
    expect(legendOf({ models: ['a', 'b'], others: true })).toEqual([
      { model: 'a', colour: 0 },
      { model: 'b', colour: 1 },
      { model: null, colour: 5 },
    ]);
    expect(
      legendOf({ models: ['a', 'b', 'c', 'd', 'e', 'f'], others: false }).map(
        (each) => each.colour,
      ),
    ).toEqual([0, 1, 2, 3, 4, 4]);
  });

  it('stacks each bucket in the order of the legend, a day with no use at zero, never missing', () => {
    const chart = chartOf(aSeries(), 'cost');

    expect(chart.bars.map((bar) => bar.start)).toEqual(['2026-09-23', '2026-09-24', '2026-09-25']);
    expect(chart.bars[1]?.segments.map((each) => [each.model, each.value])).toEqual([
      ['model-a', 5],
      ['model-b', 1],
      [null, 0.8],
    ]);
    expect(chart.bars[2]?.total).toBe(0);
    expect(chart.bars[2]?.segments.every((each) => each.value === 0)).toBe(true);
    expect(chart.max).toBe(6.8);
    expect(chart.total).toBeCloseTo(8.8);
    expect(chart.peak?.bar.start).toBe('2026-09-24');
    expect(chart.peak?.model).toBe('model-a');
  });

  it('draws tokens too, and an empty period as a flat line, never NaN', () => {
    expect(chartOf(aSeries(), 'tokens').max).toBe(900);
    const empty = chartOf(
      aSeries({ buckets: [{ start: '2026-09-25', totals: ZERO, models: [] }] }),
      'cost',
    );
    expect(empty.max).toBeGreaterThan(0);
    expect(empty.peak).toBeNull();
    expect(metricOf(ZERO, 'cost')).toBe(0);
  });

  it('names no model as the biggest of a bucket the stack cannot split', () => {
    const chart = chartOf(
      aSeries({
        models: [],
        others: false,
        buckets: [
          { start: '2026-09-25', totals: { ...ZERO, turns: 1, costUsd: '1.000000' }, models: [] },
        ],
      }),
      'cost',
    );

    expect(chart.peak?.model).toBeNull();
  });

  it('writes fewer labels on a phone', () => {
    expect(labelStep(30, true)).toBe(8);
    expect(labelStep(30, false)).toBe(3);
    expect(labelStep(3, false)).toBe(1);
  });
});

describe('the words of the chart — S-72', () => {
  it('announces a bar with its total and each model', () => {
    const chart = chartOf(aSeries(), 'cost');

    expect(barLabel(chart.bars[1] as never, context)).toBe(
      'Sep 24: $6.80 — model-a $5.00, model-b $1.00, and Others $0.80',
    );
    expect(barLabel(chart.bars[2] as never, context)).toBe('Sep 25: no use');
  });

  it('sums the chart up in a sentence, and says when there is nothing', () => {
    expect(chartSummary(chartOf(aSeries(), 'cost'), context)).toBe(
      'From Sep 23 to Sep 25, $8.80; the biggest was Sep 24, with $6.80, most of it model-a.',
    );
    expect(chartSummary({ legend: [], bars: [], max: 1, total: 0, peak: null }, context)).toBe(
      'No use in this period.',
    );
  });

  it('writes a value by its metric, and "others" by its name', () => {
    expect(chartValue(1234, 'tokens', 'en', t)).toBe('1,234');
    expect(chartValue(0.001, 'cost', 'en', t)).toBe('< $0.01');
    expect(seriesName(null, t)).toBe('Others');
    expect(seriesName('m', t)).toBe('m');
  });
});
