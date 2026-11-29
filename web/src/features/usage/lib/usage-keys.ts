import type { UsageGranularity, UsageOrder, UsageSort } from './usage-search';
import type { UsageDimension, UsageQuery, UsageSubject } from '../types/usage';

/**
 * Where the reads of the usage screen live in the cache, in one place (docs/architecture/web/04 ·
 * chaves hierárquicas): a `turn.completed` takes down `usageKeys.all`, and every read of the screen goes
 * with it (B-14, S-67) — the budgets, their standings and their alerts too (B-27).
 */
export const usageKeys = {
  all: ['usage'] as const,
  settings: () => [...usageKeys.all, 'settings'] as const,
  summary: (query: UsageQuery) => [...usageKeys.all, 'summary', query] as const,
  series: (query: UsageQuery, granularity: UsageGranularity | undefined) =>
    [...usageKeys.all, 'series', query, granularity ?? null] as const,
  breakdown: (
    query: UsageQuery,
    dimension: UsageDimension,
    table: { readonly q: string | undefined; readonly sort: UsageSort; readonly order: UsageOrder },
  ) => [...usageKeys.all, 'breakdown', dimension, query, table] as const,
  facets: (range: { readonly from: string; readonly to: string; readonly timeZone: string }) =>
    [...usageKeys.all, 'facets', range] as const,
  detail: (subject: UsageSubject) => [...usageKeys.all, 'detail', subject] as const,
  budgets: () => [...usageKeys.all, 'budgets'] as const,
  budgetStatus: () => [...usageKeys.all, 'budgetStatus'] as const,
  alerts: () => [...usageKeys.all, 'alerts'] as const,
};
