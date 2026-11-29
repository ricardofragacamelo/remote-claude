import type {
  UsageBreakdownPagePayload,
  UsageBreakdownPagePayloadRowsItem,
  UsageCard as ContractUsageCard,
  UsageDetailPayload,
  UsageFacetsPayload,
  UsageSettingsPayload,
  UsageSettingsPayloadRate,
  UsageSummaryPayload,
  UsageTimeseriesPayload,
  UsageTimeseriesPayloadBucketsItem,
  UsageTokens as ContractUsageTokens,
  UsageTotals as ContractUsageTotals,
  UsageTurn as ContractUsageTurn,
} from '@remote-claude/contracts';

/** What was used, in the canonical categories — a category no engine reported is absent, not zero. */
export type UsageTokens = ContractUsageTokens;

/** The sums of a set of turns: how many, what they used, what they cost (`null` = not reported). */
export type UsageTotals = ContractUsageTotals;

/** One card of the summary: a period, its totals and the totals of the period before it. */
export type UsageCard = ContractUsageCard;

/** `GET /usage/summary`. */
export type UsageSummary = UsageSummaryPayload;

/** `GET /usage/timeseries`. */
export type UsageSeries = UsageTimeseriesPayload;

/** One bucket of the series: a day, a week or a month, stacked by model. */
export type UsageBucket = UsageTimeseriesPayloadBucketsItem;

/** `GET /usage/breakdown`, one page. */
export type UsageBreakdownPage = UsageBreakdownPagePayload;

/** One row of a breakdown: a folder, a session, a conversation or a model. */
export type UsageRow = UsageBreakdownPagePayloadRowsItem;

/** The dimension a breakdown is cut by. */
export type UsageDimension = UsageBreakdownPagePayload['dimension'];

/** `GET /usage/sessions/:id` and `GET /usage/conversations/:engine/:id`, one page of turns. */
export type UsageDetail = UsageDetailPayload;

/** One turn of a detail. */
export type UsageTurn = ContractUsageTurn;

/** `GET /usage/facets`: what the filters offer. */
export type UsageFacets = UsageFacetsPayload;

/** `GET`/`PUT /usage/settings`. */
export type UsageSettings = UsageSettingsPayload;

/** The manual rate to another currency — an approximation, with the day it was informed (D-04). */
export type UsageRate = UsageSettingsPayloadRate;

/** The level of an export: one line per turn, or one per day. */
export type UsageExportLevel = 'turn' | 'day';

/** What every read of the screen is filtered by — the period already resolved to days. */
export interface UsageQuery {
  /** `YYYY-MM-DD`, inclusive, in `timeZone`. */
  readonly from: string;
  readonly to: string;
  readonly timeZone: string;
  readonly models: readonly string[];
  readonly folder: string | undefined;
}

/** Which session or conversation a detail is about. */
export type UsageSubject =
  | { readonly kind: 'session'; readonly sessionId: string }
  | { readonly kind: 'conversation'; readonly engine: string; readonly conversationId: string };

/** How the amounts of one session or conversation are written: its zone, the rate, its agent. */
export interface UsageAmounts {
  readonly timeZone: string;
  readonly rate: UsageRate | null;

  /** Whether its agent reports a cost at all. */
  readonly reported: boolean;
}
