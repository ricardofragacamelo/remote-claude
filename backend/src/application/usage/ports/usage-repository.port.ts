import type { Granularity, TokenCounts, UsageTurn, UsdAmount } from '@domain/usage';

/**
 * What every aggregation is scoped by: always one user — the caller, from the token, never a
 * parameter (S-40) — a half-open period, and the optional filters of the screen.
 */
export interface UsageScope {
  readonly userId: string;
  readonly from: Date;
  readonly to: Date;
  /** Only these models' shares count; empty is every model. */
  readonly models: readonly string[];
  /** Only this folder and its subfolders, by segment; `null` is every folder. */
  readonly folder: string | null;
  /**
   * Only turns recorded up to this instant — what keeps a paged breakdown from skipping or
   * repeating a row while turns are written (S-39). `null` is everything recorded.
   */
  readonly recordedUpTo: Date | null;
}

/** The sums of a set of turns. `cost` sums only the turns whose cost is known. */
export interface UsageTotals {
  readonly turns: number;
  readonly knownCostTurns: number;
  readonly tokens: TokenCounts;
  readonly cost: UsdAmount;
}

/** The whole of one bucket — its turns counted once, whatever models they used. */
export interface SeriesBucket {
  readonly bucket: string;
  readonly totals: UsageTotals;
}

/** A series as the database sums it: one cell per bucket and model, and each bucket's whole. */
export interface SeriesSums {
  readonly cells: readonly SeriesCell[];
  readonly buckets: readonly SeriesBucket[];
}

/** One cell of a series: one bucket, one model. */
export interface SeriesCell {
  /** The first day of the bucket, `YYYY-MM-DD`, in the zone asked. */
  readonly bucket: string;
  readonly model: string;
  readonly totals: UsageTotals;
}

export const BREAKDOWN_DIMENSIONS = ['folder', 'session', 'conversation', 'model'] as const;
export type BreakdownDimension = (typeof BREAKDOWN_DIMENSIONS)[number];

export const BREAKDOWN_SORTS = [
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
export type BreakdownSort = (typeof BREAKDOWN_SORTS)[number];

/** Where the next page of a breakdown begins: after this sort value and this key. */
export interface BreakdownAfter {
  readonly value: number | string;
  readonly key: string;
}

export interface BreakdownRequest {
  readonly dimension: BreakdownDimension;
  readonly sort: BreakdownSort;
  readonly order: 'asc' | 'desc';
  /** A search over the name of the row; `null` is no search. */
  readonly search: string | null;
  readonly after: BreakdownAfter | null;
  readonly limit: number;
}

/** One row of a breakdown, with the value it was sorted by — what the next cursor carries. */
export interface BreakdownRow {
  readonly key: string;
  readonly folder: string | null;
  readonly sessionId: string | null;
  readonly engine: string | null;
  readonly conversationId: string | null;
  readonly model: string | null;
  readonly startedAt: Date | null;
  readonly lastActivityAt: Date;
  readonly totals: UsageTotals;
  readonly sortValue: number | string;
}

/** Which turns a detail is about: one session, or one conversation. */
export type TurnSubject =
  | { readonly kind: 'session'; readonly sessionId: string }
  | { readonly kind: 'conversation'; readonly engine: string; readonly conversationId: string };

/** Who the turns of a subject belong to, and what spans them — what a detail is answered from. */
export interface SubjectSummary {
  readonly sessionId: string | null;
  readonly engine: string;
  readonly conversationId: string;
  readonly folders: readonly string[];
  readonly models: readonly string[];
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly totals: UsageTotals;
}

/** Where the next page of a detail's turns begins: before this turn. */
export interface TurnsBefore {
  readonly completedAt: Date;
  readonly turnId: string;
}

/** One row of an export at the level of the turn or of the day. */
export type ExportLevel = 'turn' | 'day';

export interface ExportRow {
  /** The turn's instant — `null` at the level of the day. */
  readonly completedAt: Date | null;
  /** The day, `YYYY-MM-DD` in the zone of the export — `null` at the level of the turn. */
  readonly day: string | null;
  readonly turnId: string | null;
  readonly sessionId: string | null;
  readonly engine: string | null;
  readonly conversationId: string | null;
  readonly folder: string;
  readonly model: string;
  readonly outcome: string | null;
  readonly costBasis: string | null;
  readonly turns: number;
  readonly tokens: TokenCounts;
  readonly cost: UsdAmount | null;
}

/**
 * Where the turns are kept and summed (plan 16, B-08, B-09) — PostgreSQL in production. Every read
 * is scoped by the user it is given; no method chooses an owner of its own.
 */
export interface UsageRepository {
  /**
   * Records a turn and its models in one transaction — or nothing, when the turn was already there
   * (S-27). Answers whether it was written now.
   */
  record(turn: UsageTurn): Promise<boolean>;

  /** The baseline the last turn of a conversation left, or `null` (D-02). */
  latestBaseline(
    engine: string,
    conversationId: string,
  ): Promise<Readonly<Record<string, unknown>> | null>;

  totals(scope: UsageScope): Promise<UsageTotals>;

  series(scope: UsageScope, timeZone: string, granularity: Granularity): Promise<SeriesSums>;

  /** At most `limit + 1` rows — the extra one says there is a next page. */
  breakdown(scope: UsageScope, request: BreakdownRequest): Promise<readonly BreakdownRow[]>;

  /** The models and folders of the user's turns in the period. */
  facets(
    scope: UsageScope,
  ): Promise<{ readonly models: readonly string[]; readonly folders: readonly string[] }>;

  /** Whose turns [subject] has — empty when it has none at all. */
  ownersOf(subject: TurnSubject): Promise<readonly string[]>;

  /** What spans [userId]'s turns of [subject] — `null` when there are none. */
  subject(subject: TurnSubject, userId: string): Promise<SubjectSummary | null>;

  /** [userId]'s turns of [subject], newest first — at most `limit + 1`. */
  turns(
    subject: TurnSubject,
    userId: string,
    before: TurnsBefore | null,
    limit: number,
  ): Promise<readonly UsageTurn[]>;

  /** How many rows an export of [scope] at [level] has. */
  exportCount(scope: UsageScope, level: ExportLevel, timeZone: string): Promise<number>;

  /** The rows of an export, streamed from a cursor; closing the iterator closes the cursor (S-53). */
  exportRows(scope: UsageScope, level: ExportLevel, timeZone: string): AsyncIterable<ExportRow>;

  /** Removes up to [batch] turns completed before [cutoff]; answers how many. */
  purgeBefore(cutoff: Date, batch: number): Promise<number>;
}

export const USAGE_REPOSITORY = Symbol('UsageRepository');
