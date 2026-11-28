import { searchText } from '@/shared/lib/search-text';

/** The levels of a line of the backend's log, lowest first — the order a minimum level reads. */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

/**
 * The filters of the logs screen, as the URL's search carries them (plan 18, B-07): the same
 * filter `GET /diagnostics/logs` and `diag.logs.follow` take, so a link reproduces the view.
 *
 * Every field also accepts `undefined` explicitly: the router merges a route's search into what the
 * URL carries by `Object.assign`, and only an explicit `undefined` discards an invalid value
 * underneath (the same reason `DevicesSearch` spells them out).
 */
export interface LogsSearch {
  readonly level?: LogLevel | undefined;
  readonly levels?: readonly LogLevel[] | undefined;
  readonly module?: string | undefined;
  readonly op?: string | undefined;
  readonly traceId?: string | undefined;
  readonly sessionId?: string | undefined;
  readonly userId?: string | undefined;
  readonly q?: string | undefined;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}

export type LogsSearchKey = keyof LogsSearch;

/**
 * The longest each text filter may be — the bounds of the contract's `LogFilter`, so a link the
 * backend would refuse is dropped here instead of answered with an error nobody caused by clicking.
 */
const TEXT_LIMITS = {
  module: 64,
  op: 128,
  traceId: 128,
  sessionId: 128,
  userId: 256,
  q: 200,
} as const satisfies Partial<Record<LogsSearchKey, number>>;

type TextKey = keyof typeof TEXT_LIMITS;

const TEXT_KEYS = Object.keys(TEXT_LIMITS) as TextKey[];

/** Every key the screen reads, in the order the warning names them. */
export const LOGS_SEARCH_KEYS: readonly LogsSearchKey[] = [
  'level',
  'levels',
  ...TEXT_KEYS,
  'from',
  'to',
];

function isLevel(value: unknown): value is LogLevel {
  return typeof value === 'string' && (LOG_LEVELS as readonly string[]).includes(value);
}

/** `levels` as a list or as `warn,error` — every one known, or none of them. */
function levelsOf(value: unknown): readonly LogLevel[] | undefined {
  const items = typeof value === 'string' ? value.split(',').map((each) => each.trim()) : value;

  if (!Array.isArray(items) || items.length === 0 || !items.every(isLevel)) {
    return undefined;
  }

  return [...new Set(items)];
}

/** ISO-8601: a day, and optionally a time with an offset — the form the contract's `from`/`to` take. */
const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * An instant as it was written, when it is one — `2026-02-30` is no day at all, and the browser's
 * `Date` would quietly read it as the 2nd of March.
 */
function instant(value: unknown): string | undefined {
  const raw = searchText(value);
  const parts = raw === undefined ? null : ISO_INSTANT.exec(raw);

  if (raw === undefined || parts === null || Number.isNaN(Date.parse(raw))) {
    return undefined;
  }

  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const calendar = new Date(Date.UTC(year, month - 1, day));

  return calendar.getUTCMonth() === month - 1 && calendar.getUTCDate() === day ? raw : undefined;
}

/** The period, both ends or none when it ends before it starts. */
function periodOf(search: Readonly<Record<string, unknown>>): Pick<LogsSearch, 'from' | 'to'> {
  const from = instant(search['from']);
  const to = instant(search['to']);

  if (from !== undefined && to !== undefined && Date.parse(from) > Date.parse(to)) {
    return { from: undefined, to: undefined };
  }

  return { from, to };
}

function textsOf(search: Readonly<Record<string, unknown>>): Pick<LogsSearch, TextKey> {
  return Object.fromEntries(
    TEXT_KEYS.map((key) => {
      const value = searchText(search[key]);

      return [key, value !== undefined && value.length <= TEXT_LIMITS[key] ? value : undefined];
    }),
  ) as Pick<LogsSearch, TextKey>;
}

/**
 * The search, read from whatever the URL carries — field by field, each invalid one dropped, never
 * an error the person did not cause by clicking (plan 18, S-05).
 */
export function readLogsSearch(search: Readonly<Record<string, unknown>>): LogsSearch {
  const level = search['level'];

  return {
    level: isLevel(level) ? level : undefined,
    levels: levelsOf(search['levels']),
    ...textsOf(search),
    ...periodOf(search),
  };
}

/** Whether the URL carried something under `key` at all — an empty `?q=` is nothing to warn about. */
function carried(search: Readonly<Record<string, unknown>>, key: LogsSearchKey): boolean {
  const value = search[key];

  return value !== undefined && value !== null && value !== '';
}

/**
 * The filters the URL carried and {@link readLogsSearch} had to drop — what the screen warns about,
 * so a link that lost part of itself says so instead of quietly showing more than it asked for.
 */
export function droppedLogsSearch(search: Readonly<Record<string, unknown>>): LogsSearchKey[] {
  const read = readLogsSearch(search);

  return LOGS_SEARCH_KEYS.filter((key) => carried(search, key) && read[key] === undefined);
}

/**
 * One string per view of the logs: the filters in a fixed order, so two searches that read the same
 * are the same view however the address spelled them.
 */
export function logsSearchKey(search: LogsSearch): string {
  return JSON.stringify(LOGS_SEARCH_KEYS.map((key) => search[key] ?? null));
}
