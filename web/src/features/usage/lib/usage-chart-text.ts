import type { TFunction } from 'i18next';

import type { ChartBar, ChartModel } from './usage-chart';
import { formatBucket, formatCount, moneyText } from './usage-format';
import type { UsageGranularity, UsageMetric } from './usage-search';

/** What the words of the chart are written with: its metric, its buckets, the language. */
export interface ChartContext {
  readonly metric: UsageMetric;
  readonly granularity: UsageGranularity;
  readonly locale: string;
  readonly t: TFunction;
}

/** A value of the chart, as a person reads it: money for the cost, a count for the tokens. */
export function chartValue(
  value: number,
  metric: UsageMetric,
  locale: string,
  t: TFunction,
): string {
  return metric === 'cost' ? moneyText(value.toFixed(6), locale, t) : formatCount(value, locale);
}

/** The name of a model of the stack — "others" for the group of the rest. */
export function seriesName(model: string | null, t: TFunction): string {
  return model ?? t('usage.chart.others');
}

/** What the chart says about one bar: the bucket, its total and what each model of it used. */
export function barLabel(bar: ChartBar, context: ChartContext): string {
  const { metric, granularity, locale, t } = context;
  const parts = bar.segments
    .filter((segment) => segment.value > 0)
    .map((segment) =>
      t('usage.chart.part', {
        model: seriesName(segment.model, t),
        value: chartValue(segment.value, metric, locale, t),
      }),
    );

  return t(parts.length === 0 ? 'usage.chart.barEmpty' : 'usage.chart.bar', {
    day: formatBucket(bar.start, granularity, locale),
    total: chartValue(bar.total, metric, locale, t),
    parts: new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(parts),
  });
}

/**
 * The chart in one sentence, for whoever does not see it (B-16, S-72): the period, its total, and
 * the biggest bucket with its biggest model.
 */
export function chartSummary(chart: ChartModel, context: ChartContext): string {
  const { t } = context;
  const first = chart.bars[0];
  const last = chart.bars.at(-1);

  if (first === undefined || last === undefined || chart.peak === null) {
    return t('usage.chart.summaryEmpty');
  }

  const bucket = (start: string): string =>
    formatBucket(start, context.granularity, context.locale);
  const value = (amount: number): string => chartValue(amount, context.metric, context.locale, t);

  return t('usage.chart.summary', {
    from: bucket(first.start),
    to: bucket(last.start),
    total: value(chart.total),
    day: bucket(chart.peak.bar.start),
    dayTotal: value(chart.peak.bar.total),
    model: seriesName(chart.peak.model, t),
  });
}
