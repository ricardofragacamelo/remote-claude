import { dollarsOf, tokenCount } from './usage-format';
import type { UsageMetric } from './usage-search';
import type { UsageSeries, UsageTotals } from '../types/usage';

/**
 * The colour tokens of the chart, `--chart-1…6` of `globals.css`, defined in both themes (S-71): the
 * top models take the first five by their stable order, and "others" always the sixth. Literal class
 * names, so the build keeps them.
 */
export const CHART_FILLS = [
  'fill-chart-1',
  'fill-chart-2',
  'fill-chart-3',
  'fill-chart-4',
  'fill-chart-5',
  'fill-chart-6',
] as const;

/** The same tokens as a background — the swatches of the legend and of the details. */
export const CHART_SWATCHES = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-chart-6',
] as const;

/** The colour "others" takes, whatever the number of top models. */
const OTHERS = CHART_FILLS.length - 1;

/** One model of the stack: the model (`null` for "others") and the index of its colour. */
export interface ChartSeries {
  readonly model: string | null;
  readonly colour: number;
}

/** One segment of a bar. */
export interface ChartSegment extends ChartSeries {
  readonly value: number;
}

/** One bar: a day, a week or a month. A bucket with no use is a bar of zero, never missing. */
export interface ChartBar {
  readonly start: string;
  readonly total: number;

  /** In the order of the legend, bottom to top. */
  readonly segments: readonly ChartSegment[];
}

/** What the chart draws and what its summary says. */
export interface ChartModel {
  readonly legend: readonly ChartSeries[];
  readonly bars: readonly ChartBar[];

  /** The tallest bar's total — at least 1, so an empty period draws a flat line, not `NaN`. */
  readonly max: number;
  readonly total: number;

  /** The biggest bucket and its biggest model, or `null` when nothing was used. */
  readonly peak: { readonly bar: ChartBar; readonly model: string | null } | null;
}

/** The value of a set of turns in the metric the chart shows. */
export function metricOf(totals: UsageTotals, metric: UsageMetric): number {
  return metric === 'cost' ? (dollarsOf(totals.costUsd) ?? 0) : tokenCount(totals.tokens);
}

/**
 * The legend of a series: its top models in the backend's stable order — the same model keeps its
 * colour (S-71) — and "others" last, when there is one.
 */
export function legendOf(series: Pick<UsageSeries, 'models' | 'others'>): ChartSeries[] {
  const top = series.models.map((model, index) => ({
    model,
    colour: Math.min(index, OTHERS - 1),
  }));

  return series.others ? [...top, { model: null, colour: OTHERS }] : top;
}

/** The biggest model of a bar — the first of the legend on a tie. */
function biggest(bar: ChartBar): string | null {
  let best: ChartSegment | null = null;

  for (const segment of bar.segments) {
    if (best === null || segment.value > best.value) {
      best = segment;
    }
  }

  return best?.model ?? null;
}

/** The series as bars of `metric`, stacked in the order of the legend. */
export function chartOf(series: UsageSeries, metric: UsageMetric): ChartModel {
  const legend = legendOf(series);
  const bars = series.buckets.map((bucket): ChartBar => {
    const segments = legend.map((entry) => {
      const cell = bucket.models.find((each) => each.model === entry.model);
      return { ...entry, value: cell === undefined ? 0 : metricOf(cell.totals, metric) };
    });

    return { start: bucket.start, total: metricOf(bucket.totals, metric), segments };
  });
  const peakBar = bars.reduce<ChartBar | null>(
    (best, bar) => (bar.total > (best?.total ?? 0) ? bar : best),
    null,
  );

  return {
    legend,
    bars,
    max: Math.max(1e-9, ...bars.map((bar) => bar.total)),
    total: bars.reduce((sum, bar) => sum + bar.total, 0),
    peak: peakBar === null ? null : { bar: peakBar, model: biggest(peakBar) },
  };
}

/** One segment as it is drawn: its height and the top it starts at, in the drawing's units. */
export interface DrawnSegment {
  readonly segment: ChartSegment;
  readonly height: number;
  readonly top: number;
}

/**
 * The segments of a bar as drawn, bottom to top in the order of the legend: each one sits on the
 * ones before it. A segment of zero is not drawn.
 */
export function stackOf(bar: ChartBar, max: number, height: number): DrawnSegment[] {
  const drawn: DrawnSegment[] = [];
  let top = height;

  for (const segment of bar.segments) {
    const size = (segment.value / max) * height;
    top -= size;

    if (size > 0) {
      drawn.push({ segment, height: size, top });
    }
  }

  return drawn;
}

/**
 * Every how many bars an axis label is written, so they never overlap: at most four on a phone,
 * twelve on a wider screen — the bar under each label is still there, and still focusable.
 */
export function labelStep(count: number, narrow: boolean): number {
  return Math.max(1, Math.ceil(count / (narrow ? 4 : 12)));
}
