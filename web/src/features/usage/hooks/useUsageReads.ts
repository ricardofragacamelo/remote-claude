import { usageKeys } from '../lib/usage-keys';
import type { UsageGranularity } from '../lib/usage-search';
import { fetchUsageFacets, fetchUsageSeries, fetchUsageSummary } from '../services/usage.service';
import type { UsageFacets, UsageQuery, UsageSeries, UsageSummary } from '../types/usage';
import { useUsageRead } from './usage-read';
import type { UsageRead } from './usage-read';

/** The totals of the period and the three cards (B-15) — not asked while `query` is `null`. */
export function useUsageSummary(query: UsageQuery | null): UsageRead<UsageSummary> {
  return useUsageRead(
    query === null ? [...usageKeys.all, 'summary', null] : usageKeys.summary(query),
    query === null ? null : () => fetchUsageSummary(query),
  );
}

/** The buckets of the chart (B-16) — not asked while `query` is `null`. */
export function useUsageSeries(
  query: UsageQuery | null,
  granularity: UsageGranularity | undefined,
): UsageRead<UsageSeries> {
  return useUsageRead(
    query === null ? [...usageKeys.all, 'series', null] : usageKeys.series(query, granularity),
    query === null ? null : () => fetchUsageSeries(query, granularity),
  );
}

/** What the model and folder filters offer — empty lists until they are read, or when they fail. */
export function useUsageFacets(query: UsageQuery | null): UsageFacets {
  const range =
    query === null ? null : { from: query.from, to: query.to, timeZone: query.timeZone };
  const read = useUsageRead(
    range === null ? [...usageKeys.all, 'facets', null] : usageKeys.facets(range),
    range === null ? null : () => fetchUsageFacets(range),
  );

  return read.data ?? { models: [], folders: [] };
}
