import { useId, useMemo, useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type { UsageRead } from '../hooks/usage-read';
import { chartOf } from '../lib/usage-chart';
import { chartSummary } from '../lib/usage-chart-text';
import { USAGE_HELP } from '../lib/usage-help';
import { USAGE_METRICS } from '../lib/usage-search';
import type { UsageMetric } from '../lib/usage-search';
import type { UsageSeries } from '../types/usage';
import { UsageChartPlot } from './UsageChartPlot';
import { UsageChartDetails, UsageChartTable, UsageLegend } from './UsageChartParts';

/** The label of each metric — named in full, for the i18n check. */
const METRIC_KEYS: Readonly<Record<UsageMetric, string>> = {
  cost: 'usage.chart.metricCost',
  tokens: 'usage.chart.metricTokens',
};

export interface UsageChartProps {
  readonly series: UsageRead<UsageSeries>;
  readonly metric: UsageMetric;
  onMetric(metric: UsageMetric): void;

  /** Whether the agents report a cost at all — the cost metric is not offered when none does. */
  readonly reportsCost: boolean;
  readonly asTable: boolean;
  onAsTable(asTable: boolean): void;
  readonly isolated: readonly string[] | undefined;
  onIsolate(model: string | null): void;

  /** Filters the screen to one bucket. */
  onPick(start: string, granularity: UsageSeries['granularity']): void;
}

/**
 * The daily use by model (plan 16, B-16): its four states — a skeleton in its shape, the error with
 * "try again", the empty period that teaches, the chart —, the metric switch, the legend, the
 * details of the bar in focus, the sentence that describes it, and "view as table" (S-72).
 */
export function UsageChart(props: UsageChartProps): React.JSX.Element {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-ui font-ui-strong">
          {t('usage.chart.title')}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {props.reportsCost && <MetricSwitch metric={props.metric} onMetric={props.onMetric} />}
          <IconButton
            icon={props.asTable ? BarChart3 : Table2}
            label={t(props.asTable ? 'usage.chart.asChart' : 'usage.chart.asTable')}
            aria-pressed={props.asTable}
            onClick={() => {
              props.onAsTable(!props.asTable);
            }}
          />
          <LearnMore section={USAGE_HELP.chart} topic={t('usage.topic.chart')} />
        </div>
      </div>
      <ChartBody {...props} metric={props.reportsCost ? props.metric : 'tokens'} />
    </section>
  );
}

/** Cost or tokens — two buttons, the pressed one is what the bars stack. */
function MetricSwitch({
  metric,
  onMetric,
}: {
  readonly metric: UsageMetric;
  onMetric(metric: UsageMetric): void;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('usage.chart.metric')}
      className="flex rounded-md border border-border"
    >
      {USAGE_METRICS.map((each) => (
        <button
          key={each}
          type="button"
          aria-pressed={metric === each}
          className={cn(
            'min-h-touch px-3 text-ui-sm hover:bg-accent md:min-h-7',
            metric === each && 'bg-accent text-accent-foreground',
          )}
          onClick={() => {
            onMetric(each);
          }}
        >
          {t(METRIC_KEYS[each])}
        </button>
      ))}
    </div>
  );
}

/** The chart in whichever of its four states it is. */
function ChartBody({
  series: read,
  metric,
  asTable,
  isolated,
  onIsolate,
  onPick,
}: UsageChartProps): React.JSX.Element {
  const { t } = useTranslation();
  const { data: series, isLoading, error, retry } = read;

  if (error !== null) {
    return <ErrorState error={error} onRetry={retry} />;
  }

  if (isLoading || series === undefined) {
    return <Skeleton className="h-56 w-full" aria-label={t('usage.chart.loading')} />;
  }

  if (series.buckets.every((bucket) => bucket.totals.turns === 0)) {
    return (
      <EmptyState title={t('usage.chart.emptyTitle')} description={t('usage.chart.emptyBody')} />
    );
  }

  return (
    <ChartContent
      series={series}
      metric={metric}
      asTable={asTable}
      isolated={isolated}
      onIsolate={onIsolate}
      onPick={onPick}
    />
  );
}

/** The chart, once there is something to draw. */
function ChartContent({
  series,
  metric,
  asTable,
  isolated,
  onIsolate,
  onPick,
}: Pick<UsageChartProps, 'metric' | 'asTable' | 'isolated' | 'onIsolate' | 'onPick'> & {
  readonly series: UsageSeries;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const summaryId = useId();
  const chart = useMemo(() => chartOf(series, metric), [series, metric]);
  const [active, setActive] = useState(() =>
    Math.max(0, chart.peak === null ? 0 : chart.bars.indexOf(chart.peak.bar)),
  );
  const bar = chart.bars[Math.min(active, chart.bars.length - 1)];
  const context = { metric, granularity: series.granularity, locale: i18n.language, t };

  return (
    <>
      <p id={summaryId} className="text-ui-sm text-muted-foreground">
        {chartSummary(chart, context)}
      </p>
      {asTable ? (
        <UsageChartTable chart={chart} metric={metric} granularity={series.granularity} />
      ) : (
        <UsageChartPlot
          chart={chart}
          metric={metric}
          granularity={series.granularity}
          summaryId={summaryId}
          active={active}
          onActive={setActive}
        />
      )}
      <UsageLegend legend={chart.legend} isolated={isolated} onIsolate={onIsolate} />
      {!asTable && bar !== undefined && (
        <UsageChartDetails
          bar={bar}
          metric={metric}
          granularity={series.granularity}
          onPick={(start) => {
            onPick(start, series.granularity);
          }}
        />
      )}
    </>
  );
}
