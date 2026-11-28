import { LOGS_SEARCH_KEYS } from './logs-search';
import type { LogsSearch, LogsSearchKey } from './logs-search';
import type { LogFilter } from '../types/logs';

/** The period shortcuts of the filter bar (plan 18, B-18). */
export const PERIODS = ['last15m', 'lastHour', 'sinceRestart'] as const;

export type Period = (typeof PERIODS)[number];

/** How far back each shortcut reaches; "since the restart" is the whole buffer — no period. */
const PERIOD_MS: Readonly<Record<Period, number | null>> = {
  last15m: 15 * 60_000,
  lastHour: 60 * 60_000,
  sinceRestart: null,
};

/** The filters that are an id — removable chips rather than selectors. */
export const CHIP_KEYS = ['traceId', 'sessionId', 'userId'] as const;

export type ChipKey = (typeof CHIP_KEYS)[number];

/**
 * An instant of the address as the contract takes it — ISO-8601 with an offset. The address may
 * carry a day alone, or a time with no offset, and the backend refuses both.
 */
function asInstant(value: string): string {
  return new Date(value).toISOString();
}

/**
 * The filter of the backend, from the search of the address — the same filter the page, the facets,
 * the export and the live follow are asked with, so the four can never disagree about which lines a
 * view means (plan 18, B-16).
 */
export function toLogFilter(search: LogsSearch): LogFilter {
  const filter: Record<string, unknown> = {};

  for (const key of LOGS_SEARCH_KEYS) {
    const value = search[key];

    if (value !== undefined) {
      filter[key] = key === 'from' || key === 'to' ? asInstant(value as string) : value;
    }
  }

  return filter as LogFilter;
}

/** The query string of a filter, with whatever else the route takes (a cursor, a limit). */
export function filterQuery(
  filter: LogFilter,
  extra: Readonly<Record<string, string | number | undefined>> = {},
): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries({ ...filter, ...extra })) {
    if (value === undefined) {
      continue;
    }

    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }

  const query = params.toString();
  return query === '' ? '' : `?${query}`;
}

/** The search with one filter changed — or taken out, for `undefined`. */
export function withFilter<K extends LogsSearchKey>(
  search: LogsSearch,
  key: K,
  value: LogsSearch[K],
): LogsSearch {
  return { ...search, [key]: value === '' ? undefined : value };
}

/** The search with the period of a shortcut, measured back from `now`. */
export function withPeriod(search: LogsSearch, period: Period, now: Date): LogsSearch {
  const reach = PERIOD_MS[period];

  return {
    ...search,
    from: reach === null ? undefined : new Date(now.getTime() - reach).toISOString(),
    to: undefined,
  };
}

/** Whether the view narrows anything at all — what "clear filters" has to clear. */
export function hasFilters(search: LogsSearch): boolean {
  return LOGS_SEARCH_KEYS.some((key) => search[key] !== undefined);
}

/** The ids the view is narrowed to, as removable chips. */
export function chipsOf(search: LogsSearch): readonly { key: ChipKey; value: string }[] {
  return CHIP_KEYS.flatMap((key) => {
    const value = search[key];
    return value === undefined ? [] : [{ key, value }];
  });
}

/**
 * The terms of the search with one more — `!term` to leave the lines that carry it out (D-05). A
 * term already there is not added twice.
 */
export function withTerm(q: string | undefined, term: string): string {
  const terms = (q ?? '').split(/\s+/).filter((each) => each !== '');

  return terms.includes(term) ? terms.join(' ') : [...terms, term].join(' ');
}

/**
 * A `datetime-local` value as an instant of the address — the person typed their own clock's time,
 * and the address carries an unambiguous one. Empty is no bound; a value that is no time is no bound
 * either, and the field says so.
 */
export function fromLocalInput(value: string): string | undefined {
  if (value === '') {
    return undefined;
  }

  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? undefined : time.toISOString();
}

/** An instant of the address as a `datetime-local` shows it, in this browser's clock. */
export function toLocalInput(instant: string | undefined): string {
  if (instant === undefined) {
    return '';
  }

  const time = new Date(instant);
  const offset = time.getTimezoneOffset() * 60_000;
  return new Date(time.getTime() - offset).toISOString().slice(0, 16);
}

/** The filter the selectors' counts are asked with: the view's, less the module and the operation. */
export function facetFilter(filter: LogFilter): LogFilter {
  const rest: Record<string, unknown> = { ...filter };

  delete rest['module'];
  delete rest['op'];

  return rest as LogFilter;
}
