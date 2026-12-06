/**
 * The search of `/audit` — the whole screen in the address (plan 14, B-17): the filters, the grouping,
 * the sort, the saved view open and the item open in the panel. A link pasted reproduces the screen,
 * after the sign-in too (S-76); what a link says wrongly is dropped field by field, and the screen
 * shows what it can — never an error the person did not cause (S-77).
 */

export const DECISION_FILTERS = ['notAsked', 'allowed', 'denied'] as const;
export type DecisionFilter = (typeof DECISION_FILTERS)[number];

export const OUTCOME_FILTERS = ['succeeded', 'failed', 'interrupted', 'refused', 'none'] as const;
export type OutcomeFilter = (typeof OUTCOME_FILTERS)[number];

export const PERIOD_PRESETS = ['hour', 'today', '7d', '30d', 'custom'] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export const AUDIT_GROUPS = ['none', 'session', 'turn', 'folder', 'kind'] as const;
export type AuditGroup = (typeof AUDIT_GROUPS)[number];

export const AUDIT_SORTS = ['moment', 'duration', 'kind', 'folder'] as const;
export type AuditSort = (typeof AUDIT_SORTS)[number];

export const AUDIT_TYPES = ['all', 'invocations', 'events'] as const;
export type AuditTypes = (typeof AUDIT_TYPES)[number];

export interface AuditSearch {
  readonly q?: string;
  readonly session?: string;
  readonly folder?: string;
  readonly kind?: string;
  readonly tool?: string;
  readonly rule?: string;
  readonly decision?: readonly DecisionFilter[];
  readonly outcome?: readonly OutcomeFilter[];
  readonly preset?: PeriodPreset;
  readonly from?: string;
  readonly to?: string;
  readonly types?: AuditTypes;
  readonly group?: AuditGroup;
  readonly sort?: AuditSort;
  readonly order?: 'asc' | 'desc';
  readonly view?: string;
  readonly open?: string;
}

/** The longest text a field of the search carries — a path, a search term, an id. */
const MAX_TEXT = 4_096;

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === '' || trimmed.length > MAX_TEXT ? undefined : trimmed;
}

function oneOf<T extends string>(values: readonly T[], value: unknown): T | undefined {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/** A list of known values — as a list or comma-separated —, each once, the unknown dropped. */
function listOf<T extends string>(values: readonly T[], value: unknown): T[] | undefined {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const known = [
    ...new Set(raw.map((item) => oneOf(values, item)).filter((item) => item !== undefined)),
  ];
  return known.length === 0 ? undefined : known;
}

function instant(value: unknown): string | undefined {
  const candidate = text(value);
  return candidate !== undefined && !Number.isNaN(Date.parse(candidate)) ? candidate : undefined;
}

function id(value: unknown): string | undefined {
  const candidate = text(value);
  return candidate !== undefined && ULID.test(candidate) ? candidate : undefined;
}

/** Only the fields that came well formed — the rest is left out, never an error. */
function compact(search: Record<string, unknown>): AuditSearch {
  return Object.fromEntries(
    Object.entries(search).filter(([, value]) => value !== undefined),
  ) as AuditSearch;
}

/**
 * The search, read from the address. The links of before — `sessionId`, `toolName`, `ruleId` — open
 * the same trail they always opened.
 */
export function readAuditSearch(raw: Readonly<Record<string, unknown>>): AuditSearch {
  const q = text(raw['q']);
  return compact({
    q: q !== undefined && q.length >= 3 ? q : undefined,
    session: id(raw['session']) ?? id(raw['sessionId']),
    folder: text(raw['folder']),
    kind: text(raw['kind']),
    tool: text(raw['tool']) ?? text(raw['toolName']),
    rule: text(raw['rule']) ?? text(raw['ruleId']),
    decision: listOf(DECISION_FILTERS, raw['decision']),
    outcome: listOf(OUTCOME_FILTERS, raw['outcome']),
    preset: oneOf(PERIOD_PRESETS, raw['preset']),
    from: instant(raw['from']),
    to: instant(raw['to']),
    types: oneOf(AUDIT_TYPES, raw['types']),
    group: oneOf(AUDIT_GROUPS, raw['group']),
    sort: oneOf(AUDIT_SORTS, raw['sort']),
    order: oneOf(['asc', 'desc'] as const, raw['order']),
    view: text(raw['view']),
    open: text(raw['open']),
  });
}

/** A change to the search: a field set to `undefined` is a field taken away. */
export type AuditSearchPatch = { readonly [K in keyof AuditSearch]?: AuditSearch[K] | undefined };

/** The search with a change applied — what a selector, a chip or a card sends (B-20). */
export function patched(search: AuditSearch, patch: AuditSearchPatch): AuditSearch {
  return compact({ ...search, ...patch });
}

/** The fields that filter, as a chip each — what "clear all" takes away (B-20). */
export const FILTER_FIELDS = [
  'q',
  'session',
  'folder',
  'kind',
  'tool',
  'rule',
  'decision',
  'outcome',
  'preset',
  'from',
  'to',
  'types',
] as const satisfies readonly (keyof AuditSearch)[];

export type FilterField = (typeof FILTER_FIELDS)[number];

/** The search without one filter — or without all of them. */
export function withoutFilter(search: AuditSearch, field: FilterField | 'all'): AuditSearch {
  const fields: readonly FilterField[] = field === 'all' ? FILTER_FIELDS : [field];
  return Object.fromEntries(
    Object.entries(search).filter(([key]) => !(fields as readonly string[]).includes(key)),
  ) as AuditSearch;
}

/** Whether any filter is on — what the empty state of the list answers differently (S-112). */
export function isFiltered(search: AuditSearch): boolean {
  return FILTER_FIELDS.some((field) => search[field] !== undefined);
}

/**
 * The grouping in effect: sorting by a key other than the moment turns grouping off, except by that
 * same key — the group and the order then say the same thing (S-159).
 */
export function effectiveGroup(search: AuditSearch): AuditGroup {
  const group = search.group ?? 'none';
  const sort = search.sort ?? 'moment';
  if (sort === 'moment' || group === sort) {
    return group;
  }
  return 'none';
}
