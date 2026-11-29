import {
  isUsageBreakdownPagePayload,
  isUsageDetailPayload,
  isUsageFacetsPayload,
  isUsageSettingsPayload,
  isUsageSummaryPayload,
  isUsageTimeseriesPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { checked } from '@/shared/api/checked';
import { dispositionName } from '@/shared/lib/download';
import type { UsageGranularity, UsageOrder, UsageSort } from '../lib/usage-search';
import type {
  UsageBreakdownPage,
  UsageDetail,
  UsageDimension,
  UsageExportLevel,
  UsageFacets,
  UsageQuery,
  UsageSeries,
  UsageSettings,
  UsageSubject,
  UsageSummary,
} from '../types/usage';

/** How many rows a page of a breakdown asks for. */
export const BREAKDOWN_PAGE_LIMIT = 50;

/** The filters every read takes, as a query string — `model` repeated, one per model. */
function filterParams(query: UsageQuery): URLSearchParams {
  const params = new URLSearchParams({ from: query.from, to: query.to, tz: query.timeZone });

  for (const model of query.models) {
    params.append('model', model);
  }

  if (query.folder !== undefined) {
    params.set('folder', query.folder);
  }

  return params;
}

/**
 * The totals of the period and the three cards — today, the last 7 days, this month — each with
 * the period before it (plan 16, B-09).
 *
 * @throws {import('@/shared/api/errors').AppError} `USAGE_RANGE_TOO_LONG` for a period past the ceiling; `INVALID_INPUT` for one
 *   out of order
 */
export async function fetchUsageSummary(query: UsageQuery): Promise<UsageSummary> {
  const payload = await api.get<unknown>(`/usage/summary?${filterParams(query).toString()}`);
  return checked(payload, isUsageSummaryPayload, 'usage-summary-shape');
}

/** One bucket per day, week or month of the period, stacked by model — an empty one with zeros. */
export async function fetchUsageSeries(
  query: UsageQuery,
  granularity: UsageGranularity | undefined,
): Promise<UsageSeries> {
  const params = filterParams(query);

  if (granularity !== undefined) {
    params.set('granularity', granularity);
  }

  const payload = await api.get<unknown>(`/usage/timeseries?${params.toString()}`);
  return checked(payload, isUsageTimeseriesPayload, 'usage-series-shape');
}

/** What a breakdown is ordered and searched by. */
export interface BreakdownRequest {
  readonly dimension: UsageDimension;
  readonly q: string | undefined;
  readonly sort: UsageSort;
  readonly order: UsageOrder;
}

/** One page of a breakdown — the first for a `null` cursor, the next by the one the last handed out. */
export async function fetchUsageBreakdown(
  query: UsageQuery,
  request: BreakdownRequest,
  cursor: string | null,
): Promise<UsageBreakdownPage> {
  const params = filterParams(query);
  params.set('dimension', request.dimension);
  params.set('sort', request.sort);
  params.set('order', request.order);
  params.set('limit', String(BREAKDOWN_PAGE_LIMIT));

  if (request.q !== undefined) {
    params.set('q', request.q);
  }

  if (cursor !== null) {
    params.set('cursor', cursor);
  }

  const payload = await api.get<unknown>(`/usage/breakdown?${params.toString()}`);
  return checked(payload, isUsageBreakdownPagePayload, 'usage-breakdown-shape');
}

/** The models and folders present in the period — what the filters offer, so nobody types a name. */
export async function fetchUsageFacets(range: {
  readonly from: string;
  readonly to: string;
  readonly timeZone: string;
}): Promise<UsageFacets> {
  const params = new URLSearchParams({ from: range.from, to: range.to, tz: range.timeZone });
  const payload = await api.get<unknown>(`/usage/facets?${params.toString()}`);
  return checked(payload, isUsageFacetsPayload, 'usage-facets-shape');
}

/** The path of a detail — each id escaped, whatever a link put in it. */
function detailPath(subject: UsageSubject): string {
  return subject.kind === 'session'
    ? `/usage/sessions/${encodeURIComponent(subject.sessionId)}`
    : `/usage/conversations/${encodeURIComponent(subject.engine)}/${encodeURIComponent(subject.conversationId)}`;
}

/**
 * One page of the turns of a session or a conversation, newest first, with its totals.
 *
 * @throws {import('@/shared/api/errors').AppError} `FORBIDDEN` for somebody else's; `NOT_FOUND` for one with no turn (S-87)
 */
export async function fetchUsageDetail(
  subject: UsageSubject,
  cursor: string | null,
): Promise<UsageDetail> {
  const suffix = cursor === null ? '' : `?${new URLSearchParams({ cursor }).toString()}`;
  const payload = await api.get<unknown>(`${detailPath(subject)}${suffix}`);
  return checked(payload, isUsageDetailPayload, 'usage-detail-shape');
}

/** A file the export became: its bytes, and the name the backend gave it. */
export interface UsageExportFile {
  readonly blob: Blob;
  readonly name: string;
}

/**
 * The turns — or the days — of the current filters as CSV (plan 16, B-10, B-20), named by the
 * backend.
 *
 * @throws {import('@/shared/api/errors').AppError} `USAGE_EXPORT_TOO_LARGE` past the ceiling of rows — exporting by day is the way
 *   out (S-79)
 */
export async function exportUsage(
  query: UsageQuery,
  level: UsageExportLevel,
): Promise<UsageExportFile> {
  const params = filterParams(query);
  params.set('level', level);
  const response = await api.bytes(`/usage/export.csv?${params.toString()}`);

  return {
    blob: response.blob,
    name: dispositionName(response.header('content-disposition')) ?? `usage-${level}.csv`,
  };
}

/** The zone the user's days are cut in — `null` before the first visit — and the manual rate. */
export async function fetchUsageSettings(): Promise<UsageSettings> {
  const payload = await api.get<unknown>('/usage/settings');
  return checked(payload, isUsageSettingsPayload, 'usage-settings-shape');
}

/**
 * Records the zone and the manual rate.
 *
 * @throws {import('@/shared/api/errors').AppError} `INVALID_INPUT` (`usage.error.timeZoneUnknown`) for a zone the server does not
 *   know
 */
export async function saveUsageSettings(settings: {
  readonly timeZone: string;
  readonly rate: UsageSettings['rate'];
}): Promise<UsageSettings> {
  const payload = await api.put<unknown>('/usage/settings', settings);
  return checked(payload, isUsageSettingsPayload, 'usage-settings-shape');
}
