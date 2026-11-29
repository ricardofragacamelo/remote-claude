import {
  addDays,
  daysBetween,
  formatLocalDate,
  localDateOf,
  nextPeriodStartDate,
  periodStartDate,
  previousPeriod,
  startOfDay,
  totalTokens,
  UsageForbiddenError,
  UsageNotFoundError,
  UsdAmount,
} from '@domain/usage';
import type { Clock } from '@domain/shared';
import type { Granularity, LocalDate, UsageTurn } from '@domain/usage';
import type { ConversationTitles } from './ports/conversation-titles.port';
import type {
  BreakdownAfter,
  BreakdownDimension,
  BreakdownRequest,
  BreakdownRow,
  SubjectSummary,
  TurnSubject,
  UsageRepository,
  UsageScope,
  UsageTotals,
} from './ports/usage-repository.port';
import type { UsageSettingsRepository } from './ports/usage-settings.port';
import { decodeCursor, encodeCursor, isInstant, isObject } from './usage-cursor';
import { daysPeriod, FALLBACK_TIME_ZONE, resolvePeriod } from './usage-period';
import type { AskedPeriod, ResolvedPeriod } from './usage-period';

/** What every query of the screen may be filtered by. */
export interface UsageQuery extends AskedPeriod {
  /** An IANA zone the DTO checked; `null` is the user's own, or UTC. */
  readonly timeZone: string | null;
  readonly models: readonly string[];
  readonly folder: string | null;
}

/** One card: a period, its totals, and the totals of the equivalent period before it. */
export interface CardView {
  readonly from: string;
  readonly to: string;
  readonly totals: UsageTotals;
  readonly previous: UsageTotals;
}

export interface SummaryView {
  readonly timeZone: string;
  readonly from: string;
  readonly to: string;
  readonly totals: UsageTotals;
  readonly cards: {
    readonly today: CardView;
    readonly last7Days: CardView;
    readonly month: CardView;
  };
}

/** One model of a bucket — `null` is every model beyond the top ones, summed ("others"). */
export interface BucketModel {
  readonly model: string | null;
  readonly totals: UsageTotals;
}

export interface TimeseriesView {
  readonly timeZone: string;
  readonly granularity: Granularity;
  /** The top models, by name; the rest are summed under `model: null` in the buckets. */
  readonly models: readonly string[];
  /** Whether any bucket has the "others" group. */
  readonly others: boolean;
  readonly buckets: readonly {
    readonly start: string;
    readonly totals: UsageTotals;
    readonly models: readonly BucketModel[];
  }[];
}

export interface BreakdownRowView extends BreakdownRow {
  readonly title: string | null;
}

export interface BreakdownView {
  readonly dimension: BreakdownDimension;
  readonly rows: readonly BreakdownRowView[];
  readonly nextCursor: string | null;
}

/** What a page of a breakdown is asked with: the filters, the request, and the cursor as received. */
export interface BreakdownAsk extends UsageQuery, Omit<BreakdownRequest, 'after'> {
  readonly cursor: string | null;
}

export interface DetailView extends SubjectSummary {
  readonly kind: TurnSubject['kind'];
  readonly title: string | null;
  readonly turns: readonly UsageTurn[];
  readonly nextCursor: string | null;
}

/** How many models a series names before summing the rest as "others" (S-35). */
export const SERIES_TOP_MODELS = 5;

/** Past this many days a series is cut by week, and past {@link MONTH_AFTER_DAYS} by month (B-16). */
export const WEEK_AFTER_DAYS = 90;
export const MONTH_AFTER_DAYS = 731;

/** The empty sum. */
export const NO_TOTALS: UsageTotals = {
  turns: 0,
  knownCostTurns: 0,
  tokens: {},
  cost: UsdAmount.ZERO,
};

/** [a] + [b]. */
export function addTotals(a: UsageTotals, b: UsageTotals): UsageTotals {
  const tokens: Record<string, number> = { ...a.tokens };
  for (const [name, value] of Object.entries(b.tokens) as [string, number][]) {
    tokens[name] = (tokens[name] ?? 0) + value;
  }

  return {
    turns: a.turns + b.turns,
    knownCostTurns: a.knownCostTurns + b.knownCostTurns,
    tokens,
    cost: a.cost.plus(b.cost),
  };
}

interface BreakdownCursor {
  readonly v: number | string;
  readonly k: string;
  readonly a: string;
}

function isBreakdownCursor(value: unknown): value is BreakdownCursor {
  return (
    isObject(value) &&
    (typeof value['v'] === 'number' || typeof value['v'] === 'string') &&
    typeof value['k'] === 'string' &&
    isInstant(value['a'])
  );
}

interface TurnsCursor {
  readonly c: string;
  readonly t: string;
}

function isTurnsCursor(value: unknown): value is TurnsCursor {
  return isObject(value) && isInstant(value['c']) && typeof value['t'] === 'string';
}

/** The page of turns a detail shows at a time. */
export const DETAIL_PAGE = 50;

/**
 * The reads of the usage screen (plan 16, B-09): summary, series, breakdown, facets and the detail
 * of a session or a conversation. Every one is scoped by the caller — the user of the token, never a
 * parameter (S-40) — and cut in the zone asked, the user's own, or UTC.
 */
export class QueryUsageUseCase {
  constructor(
    private readonly repository: UsageRepository,
    private readonly settings: UsageSettingsRepository,
    private readonly titles: ConversationTitles,
    private readonly clock: Clock,
  ) {}

  /** The totals of the period, and the three cards with what came before each (S-32). */
  async summary(userId: string, query: UsageQuery): Promise<SummaryView> {
    const timeZone = await this.zoneOf(userId, query.timeZone);
    const now = this.clock.now();
    const period = resolvePeriod(query, timeZone, now);
    const today = localDateOf(now, timeZone);
    const month = this.monthOf(today, timeZone);

    const [totals, todayCard, last7Days, monthCard] = await Promise.all([
      this.repository.totals(this.scopeOf(userId, period, query)),
      this.card(
        userId,
        query,
        daysPeriod(today, today, timeZone),
        daysPeriod(addDays(today, -1), addDays(today, -1), timeZone),
      ),
      this.card(
        userId,
        query,
        daysPeriod(addDays(today, -6), today, timeZone),
        daysPeriod(addDays(today, -13), addDays(today, -7), timeZone),
      ),
      this.card(userId, query, month.current, month.previous),
    ]);

    return {
      timeZone,
      from: formatLocalDate(period.fromDate),
      to: formatLocalDate(period.toDate),
      totals,
      cards: { today: todayCard, last7Days, month: monthCard },
    };
  }

  /**
   * One bucket per day, week or month of the period — an empty one with zeros, never missing
   * (S-34) — stacked by the top models, the rest summed as "others" so a bucket's models always
   * add up to its tokens and cost (S-35). A bucket's turns are counted once; a model's are the turns
   * that used it.
   */
  async timeseries(
    userId: string,
    query: UsageQuery & { readonly granularity: Granularity | null },
  ): Promise<TimeseriesView> {
    const timeZone = await this.zoneOf(userId, query.timeZone);
    const period = resolvePeriod(query, timeZone, this.clock.now());
    const granularity = query.granularity ?? granularityFor(period);
    const sums = await this.repository.series(
      this.scopeOf(userId, period, query),
      timeZone,
      granularity,
    );
    const cells = sums.cells;
    const wholes = new Map(sums.buckets.map((bucket) => [bucket.bucket, bucket.totals]));
    const top = topModels(cells.map((cell) => ({ model: cell.model, totals: cell.totals })));
    const hasOthers = cells.some((cell) => !top.includes(cell.model));

    const buckets = bucketStarts(period, granularity).map((start) => {
      const byModel = new Map<string | null, UsageTotals>();
      for (const cell of cells.filter((candidate) => candidate.bucket === start)) {
        const model = top.includes(cell.model) ? cell.model : null;
        byModel.set(model, addTotals(byModel.get(model) ?? NO_TOTALS, cell.totals));
      }
      const models = [...byModel.entries()].map(([model, totals]) => ({ model, totals }));
      return { start, totals: wholes.get(start) ?? NO_TOTALS, models };
    });

    return {
      timeZone,
      granularity,
      models: [...top].sort(),
      others: hasOthers,
      buckets,
    };
  }

  /** One row per folder, session, conversation or model, paged by a cursor that holds still (S-38, S-39). */
  async breakdown(userId: string, ask: BreakdownAsk): Promise<BreakdownView> {
    const timeZone = await this.zoneOf(userId, ask.timeZone);
    const period = resolvePeriod(ask, timeZone, this.clock.now());
    const cursor = ask.cursor === null ? null : decodeCursor(ask.cursor, isBreakdownCursor);
    const asOf = cursor === null ? this.clock.now() : new Date(cursor.a);
    const after: BreakdownAfter | null =
      cursor === null ? null : { value: cursor.v, key: cursor.k };

    const rows = await this.repository.breakdown(
      { ...this.scopeOf(userId, period, ask), recordedUpTo: asOf },
      {
        dimension: ask.dimension,
        sort: ask.sort,
        order: ask.order,
        search: ask.search,
        after,
        limit: ask.limit,
      },
    );
    const page = rows.slice(0, ask.limit);
    const last = page.at(-1);

    return {
      dimension: ask.dimension,
      rows: await Promise.all(page.map((row) => this.titled(userId, ask.dimension, row))),
      nextCursor:
        rows.length > ask.limit && last !== undefined
          ? encodeCursor({ v: last.sortValue, k: last.key, a: asOf.toISOString() })
          : null,
    };
  }

  /** The models and folders of the user's turns in the period — what the filters offer. */
  async facets(
    userId: string,
    query: AskedPeriod & { readonly timeZone: string | null },
  ): Promise<{ readonly models: readonly string[]; readonly folders: readonly string[] }> {
    const timeZone = await this.zoneOf(userId, query.timeZone);
    const period = resolvePeriod(query, timeZone, this.clock.now());
    return this.repository.facets(this.scopeOf(userId, period, { models: [], folder: null }));
  }

  /**
   * One session or one conversation of the caller, with its turns, newest first.
   *
   * @throws {UsageForbiddenError} it has turns, all of somebody else (S-41)
   * @throws {UsageNotFoundError} it has no turn recorded at all (S-41)
   */
  async detail(userId: string, subject: TurnSubject, cursor: string | null): Promise<DetailView> {
    const label = subject.kind === 'session' ? subject.sessionId : subject.conversationId;
    const owners = await this.repository.ownersOf(subject);

    if (!owners.includes(userId)) {
      throw owners.length === 0 ? new UsageNotFoundError(label) : new UsageForbiddenError(label);
    }

    const summary = await this.repository.subject(subject, userId);
    if (summary === null) {
      throw new UsageNotFoundError(label);
    }

    const before = cursor === null ? null : decodeCursor(cursor, isTurnsCursor);
    const turns = await this.repository.turns(
      subject,
      userId,
      before === null ? null : { completedAt: new Date(before.c), turnId: before.t },
      DETAIL_PAGE,
    );
    const page = turns.slice(0, DETAIL_PAGE);
    const last = page.at(-1);
    const folder = summary.folders[0] ?? '';

    return {
      kind: subject.kind,
      sessionId: summary.sessionId,
      engine: summary.engine,
      conversationId: summary.conversationId,
      title: await this.titles.titleOf({
        userId,
        engine: summary.engine,
        conversationId: summary.conversationId,
        folder,
      }),
      folders: summary.folders,
      models: summary.models,
      startedAt: summary.startedAt,
      endedAt: summary.endedAt,
      totals: summary.totals,
      turns: page,
      nextCursor:
        turns.length > DETAIL_PAGE && last !== undefined
          ? encodeCursor({ c: last.completedAt.toISOString(), t: last.turnId })
          : null,
    };
  }

  /** The zone asked, else the user's own, else UTC. */
  async zoneOf(userId: string, asked: string | null): Promise<string> {
    return asked ?? (await this.settings.read(userId)).timeZone ?? FALLBACK_TIME_ZONE;
  }

  /** [userId]'s scope over [period], with the filters of [query]. */
  scopeOf(
    userId: string,
    period: ResolvedPeriod,
    query: Pick<UsageQuery, 'models' | 'folder'>,
  ): UsageScope {
    return {
      userId,
      from: period.from,
      to: period.to,
      models: query.models,
      folder: query.folder,
      recordedUpTo: null,
    };
  }

  private async card(
    userId: string,
    query: UsageQuery,
    current: ResolvedPeriod,
    previous: ResolvedPeriod,
  ): Promise<CardView> {
    const [totals, before] = await Promise.all([
      this.repository.totals(this.scopeOf(userId, current, query)),
      this.repository.totals(this.scopeOf(userId, previous, query)),
    ]);
    return {
      from: formatLocalDate(current.fromDate),
      to: formatLocalDate(current.toDate),
      totals,
      previous: before,
    };
  }

  /** The month of [today], whole, and the whole month before it. */
  private monthOf(
    today: LocalDate,
    timeZone: string,
  ): { readonly current: ResolvedPeriod; readonly previous: ResolvedPeriod } {
    const first = periodStartDate(today, 'month');
    const last = addDays(nextPeriodStartDate(first, 'month'), -1);
    const current = daysPeriod(first, last, timeZone);
    const before = previousPeriod(
      { start: startOfDay(first, timeZone), end: current.to },
      timeZone,
      'month',
    );
    const beforeFirst = localDateOf(before.start, timeZone);
    return { current, previous: daysPeriod(beforeFirst, addDays(first, -1), timeZone) };
  }

  /** A row with the title of its conversation, when it is one. */
  private async titled(
    userId: string,
    dimension: BreakdownDimension,
    row: BreakdownRow,
  ): Promise<BreakdownRowView> {
    const named = dimension === 'conversation' || dimension === 'session';
    const title =
      named && row.engine !== null && row.conversationId !== null && row.folder !== null
        ? await this.titles.titleOf({
            userId,
            engine: row.engine,
            conversationId: row.conversationId,
            folder: row.folder,
          })
        : null;
    return { ...row, title };
  }
}

/** The granularity a period is shown at when none is asked: day, week past 90 days, month past two years. */
export function granularityFor(period: ResolvedPeriod): Granularity {
  const days = daysBetween(period.fromDate, period.toDate);
  if (days > MONTH_AFTER_DAYS) {
    return 'month';
  }
  return days > WEEK_AFTER_DAYS ? 'week' : 'day';
}

/** The first day of every bucket of [period], in order. */
export function bucketStarts(period: ResolvedPeriod, granularity: Granularity): string[] {
  const starts: string[] = [];
  const end = formatLocalDate(period.toDate);
  let day = periodStartDate(period.fromDate, granularity);

  while (formatLocalDate(day) <= end) {
    starts.push(formatLocalDate(day));
    day = nextPeriodStartDate(day, granularity);
  }

  return starts;
}

/** The models that cost the most over the whole period — by tokens when nothing has a cost. */
export function topModels(
  cells: readonly { readonly model: string; readonly totals: UsageTotals }[],
): string[] {
  const sums = new Map<string, UsageTotals>();
  for (const cell of cells) {
    sums.set(cell.model, addTotals(sums.get(cell.model) ?? NO_TOTALS, cell.totals));
  }

  return [...sums.entries()]
    .sort(
      ([nameA, a], [nameB, b]) =>
        b.cost.compare(a.cost) ||
        totalTokens(b.tokens) - totalTokens(a.tokens) ||
        nameA.localeCompare(nameB),
    )
    .slice(0, SERIES_TOP_MODELS)
    .map(([model]) => model);
}
