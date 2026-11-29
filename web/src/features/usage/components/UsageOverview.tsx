import { useUsageSeries } from '../hooks/useUsageReads';
import { addDays, daysBetween } from '../lib/usage-period';
import type { UsageTabBodyProps } from '../lib/usage-tabs';
import type { UsageSeries } from '../types/usage';
import { UsageChart } from './UsageChart';
import { UsageEnginePanels } from './UsageEnginePanels';

/** The last day of the bucket that starts on `start`. */
function bucketEnd(start: string, granularity: UsageSeries['granularity']): string {
  if (granularity === 'day') {
    return start;
  }

  if (granularity === 'week') {
    return addDays(start, 6);
  }

  // The day before the first of the next month.
  const next = addDays(start, 31);
  return addDays(`${next.slice(0, 7)}-01`, -1);
}

/**
 * The overview tab (plan 16, B-16, B-21): the chart of the period by model, and what the engines
 * registered for it — the limits of the account.
 */
export function UsageOverview({ view }: UsageTabBodyProps): React.JSX.Element {
  const { search, onSearch, query } = view;
  const series = useUsageSeries(query, search.granularity);

  return (
    <div className="flex flex-col gap-6">
      {query !== null && (
        <UsageChart
          series={series}
          metric={search.metric}
          onMetric={(metric) => {
            onSearch({ ...search, metric }, { replace: true });
          }}
          reportsCost={view.reportsCost}
          asTable={search.table === true}
          onAsTable={(table) => {
            onSearch({ ...search, table: table ? true : undefined }, { replace: true });
          }}
          isolated={search.model}
          onIsolate={(model) => {
            onSearch({ ...search, model: model === null ? undefined : [model] });
          }}
          onPick={(start, granularity) => {
            const to = bucketEnd(start, granularity);
            onSearch({
              ...search,
              preset: 'custom',
              from: start,
              to: daysBetween(to, query.to) < 0 ? query.to : to,
              granularity: undefined,
            });
          }}
        />
      )}
      {query !== null && <UsageEnginePanels placement="panel" timeZone={query.timeZone} />}
    </div>
  );
}
