import { searchChoice, searchText } from '@/shared/lib/search-text';
import { isDay, USAGE_PRESETS } from './usage-period';
import type { UsagePreset } from './usage-period';
import { DEFAULT_USAGE_TAB, usageTabs } from './usage-tabs';

/** The columns a breakdown can be ordered by — the `sort` of `GET /usage/breakdown`. */
export const USAGE_SORTS = [
  'name',
  'turns',
  'inputTokens',
  'outputTokens',
  'cacheReadTokens',
  'cacheWriteTokens',
  'cacheHit',
  'cost',
  'averageCost',
  'lastActivity',
] as const;

export type UsageSort = (typeof USAGE_SORTS)[number];

export type UsageOrder = 'asc' | 'desc';

/** How the chart cuts the period — `undefined` is the backend's choice by length (B-16). */
export const USAGE_GRANULARITIES = ['day', 'week', 'month'] as const;

export type UsageGranularity = (typeof USAGE_GRANULARITIES)[number];

/** What the chart stacks. */
export const USAGE_METRICS = ['cost', 'tokens'] as const;

export type UsageMetric = (typeof USAGE_METRICS)[number];

/** How many models a link may filter by — the backend's own ceiling. */
const MAX_MODELS = 32;

/**
 * Everything the usage screen reads from the URL's search (plan 16, B-05, B-18): the tab, the
 * period, the filters, what the chart shows, and the order and search of a table — so a link
 * reproduces the screen (S-06, S-75).
 *
 * Every optional field also accepts `undefined` explicitly: the router merges a route's search into
 * what the URL carries, and only an explicit `undefined` discards an invalid value underneath.
 */
export interface UsageSearch {
  readonly tab: string;
  readonly preset: UsagePreset;

  /** The ends of a `custom` period — ignored for any other preset. */
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly model?: readonly string[] | undefined;
  readonly folder?: string | undefined;
  readonly granularity?: UsageGranularity | undefined;
  readonly metric: UsageMetric;
  readonly q?: string | undefined;
  readonly sort: UsageSort;
  readonly order: UsageOrder;

  /** The chart is shown as a table. */
  readonly table?: true | undefined;
}

export const DEFAULT_USAGE_SEARCH: UsageSearch = {
  tab: DEFAULT_USAGE_TAB,
  preset: '30d',
  metric: 'cost',
  sort: 'cost',
  order: 'desc',
};

/** The models of a link: one, or many — each a non-blank string; nothing else survives. */
function modelsOf(value: unknown): readonly string[] | undefined {
  const raw = Array.isArray(value) ? (value as unknown[]) : [value];
  const models = [
    ...new Set(raw.map(searchText).filter((each): each is string => each !== undefined)),
  ];

  return models.length === 0 ? undefined : models.slice(0, MAX_MODELS);
}

/** A tab somebody registered — the overview for anything else. */
function tabOf(value: unknown): string {
  const ids = usageTabs.entries().map((entry) => entry.id);
  return searchChoice(value, ids) ?? DEFAULT_USAGE_TAB;
}

/**
 * The search, read from whatever the URL carries — field by field, each invalid one falling back to
 * its default, never an error the person did not cause (S-06). A period whose ends are each a real
 * day but out of order is kept: that is what the person asked for, and the screen says what is
 * wrong with it (S-76).
 */
export function readUsageSearch(search: Readonly<Record<string, unknown>>): UsageSearch {
  const preset = searchChoice(search['preset'], USAGE_PRESETS) ?? DEFAULT_USAGE_SEARCH.preset;
  const custom = preset === 'custom';

  return {
    tab: tabOf(search['tab']),
    preset,
    from: custom && isDay(search['from']) ? search['from'] : undefined,
    to: custom && isDay(search['to']) ? search['to'] : undefined,
    model: modelsOf(search['model']),
    folder: searchText(search['folder']),
    granularity: searchChoice(search['granularity'], USAGE_GRANULARITIES),
    metric: searchChoice(search['metric'], USAGE_METRICS) ?? DEFAULT_USAGE_SEARCH.metric,
    q: searchText(search['q']),
    sort: searchChoice(search['sort'], USAGE_SORTS) ?? DEFAULT_USAGE_SEARCH.sort,
    order: searchChoice(search['order'], ['asc', 'desc']) ?? DEFAULT_USAGE_SEARCH.order,
    table: search['table'] === true ? true : undefined,
  };
}

/** Whether the search narrows the period or the turns beyond the default — "clear filters" shows. */
export function hasFilters(search: UsageSearch): boolean {
  return (
    search.preset !== DEFAULT_USAGE_SEARCH.preset ||
    search.model !== undefined ||
    search.folder !== undefined ||
    search.granularity !== undefined
  );
}

/** The search with every filter back at its default — the tab, the chart and the order stay. */
export function withoutFilters(search: UsageSearch): UsageSearch {
  return {
    ...search,
    preset: DEFAULT_USAGE_SEARCH.preset,
    from: undefined,
    to: undefined,
    model: undefined,
    folder: undefined,
    granularity: undefined,
  };
}
