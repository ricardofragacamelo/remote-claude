import {
  isAuditEventDetailPayload,
  isAuditFacetsPayload,
  isAuditInvocationDetailPayload,
  isAuditSummaryPayload,
  isAuditTimelinePagePayload,
  isAuditViewListPayload,
  isAuditViewResponsePayload,
  isToolDiffPayload,
} from '@remote-claude/contracts';
import type {
  AuditEventDetailPayload,
  AuditFacetsPayload,
  AuditInvocationDetailPayload,
  AuditSummaryPayload,
  AuditTimelinePagePayload,
  AuditViewListPayload,
  AuditViewResponsePayload,
  ToolDiffPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { checked } from '@/shared/api/checked';
import { dispositionName } from '@/shared/lib/download';

function withQuery(path: string, query: URLSearchParams): string {
  const text = query.toString();
  return text === '' ? path : `${path}?${text}`;
}

/**
 * One page of the timeline (plan 14, B-17): the query a search asks for, after the cursor of the page
 * before it.
 *
 * @throws {import('@/shared/api/errors').AppError} `FORBIDDEN` for somebody else's session (S-87),
 *   `INVALID_INPUT` for what the server does not understand
 */
export async function fetchTimeline(
  query: URLSearchParams,
  cursor: string | null,
): Promise<AuditTimelinePagePayload> {
  const page = new URLSearchParams(query);
  if (cursor !== null) {
    page.set('cursor', cursor);
  }
  return checked(
    await api.get<unknown>(withQuery('/audit/timeline', page)),
    isAuditTimelinePagePayload,
    'audit-timeline',
  );
}

export async function fetchSummary(query: URLSearchParams): Promise<AuditSummaryPayload> {
  return checked(
    await api.get<unknown>(withQuery('/audit/summary', query)),
    isAuditSummaryPayload,
    'audit-summary',
  );
}

/** What the selectors offer, in the period of the search. */
export async function fetchFacets(query: URLSearchParams): Promise<AuditFacetsPayload> {
  const period = new URLSearchParams();
  for (const name of ['from', 'to']) {
    const value = query.get(name);
    if (value !== null) {
      period.set(name, value);
    }
  }
  return checked(
    await api.get<unknown>(withQuery('/audit/facets', period)),
    isAuditFacetsPayload,
    'audit-facets',
  );
}

/**
 * One invocation by its permanent address.
 *
 * @throws {import('@/shared/api/errors').AppError} `AUDIT_ENTRY_PURGED` (410), `AUDIT_ENTRY_NOT_FOUND`
 *   (404), `FORBIDDEN` (403)
 */
export async function fetchInvocation(id: string): Promise<AuditInvocationDetailPayload> {
  return checked(
    await api.get<unknown>(`/audit/invocations/${encodeURIComponent(id)}`),
    isAuditInvocationDetailPayload,
    'audit-invocation',
  );
}

/**
 * The diff of an invocation that wrote a file, from its recorded input — the file before it unknown
 * (plan 14, B-28).
 *
 * @throws {import('@/shared/api/errors').AppError} `DIFF_NOT_APPLICABLE` (422) for a call that wrote
 *   no file
 */
export async function fetchInvocationDiff(id: string): Promise<ToolDiffPayload> {
  return checked(
    await api.get<unknown>(`/audit/invocations/${encodeURIComponent(id)}/diff`),
    isToolDiffPayload,
    'audit-diff',
  );
}

/** One invocation by the pair a tool card knows — what "see in the trail" opens (S-137). */
export async function fetchInvocationByToolUse(
  sessionId: string,
  toolUseId: string,
): Promise<AuditInvocationDetailPayload> {
  const query = new URLSearchParams({ sessionId, toolUseId });
  return checked(
    await api.get<unknown>(withQuery('/audit/invocations', query)),
    isAuditInvocationDetailPayload,
    'audit-invocation',
  );
}

export async function fetchEvent(id: string): Promise<AuditEventDetailPayload> {
  return checked(
    await api.get<unknown>(`/audit/events/${encodeURIComponent(id)}`),
    isAuditEventDetailPayload,
    'audit-event',
  );
}

export async function fetchViews(): Promise<AuditViewListPayload> {
  return checked(await api.get<unknown>('/audit/views'), isAuditViewListPayload, 'audit-views');
}

/** Saves a view; the same `requestKey` twice is one view (S-103). */
export async function saveView(view: {
  readonly name: string;
  readonly filters: Readonly<Record<string, unknown>>;
  readonly requestKey: string;
}): Promise<AuditViewResponsePayload> {
  return checked(
    await api.post<unknown>('/audit/views', view),
    isAuditViewResponsePayload,
    'audit-view',
  );
}

export async function renameView(id: string, name: string): Promise<AuditViewResponsePayload> {
  return checked(
    await api.patch<unknown>(`/audit/views/${encodeURIComponent(id)}`, { name }),
    isAuditViewResponsePayload,
    'audit-view',
  );
}

export async function deleteView(id: string): Promise<void> {
  await api.delete(`/audit/views/${encodeURIComponent(id)}`);
}

/** The formats an export of the trail is written in (ADR-026). */
export type AuditExportFormat = 'jsonl' | 'csv';

/** A file of the trail, ready to save — named by the backend. */
export interface AuditExportFile {
  readonly blob: Blob;
  readonly name: string;
}

/**
 * The trail as a file (plan 14, B-32, ADR-026): the recorded export of the filter of the list.
 *
 * @throws {import('@/shared/api/errors').AppError} `AUDIT_EXPORT_TOO_LARGE` (422) past the ceiling,
 *   `FORBIDDEN` (403), `INTERNAL_ERROR` when the trail could not record it
 */
export async function exportTrail(
  query: URLSearchParams,
  format: AuditExportFormat,
): Promise<AuditExportFile> {
  const params = new URLSearchParams(query);
  params.set('format', format);
  const response = await api.bytes(`/audit/export?${params.toString()}`);
  return {
    blob: response.blob,
    name: dispositionName(response.header('content-disposition')) ?? `audit-trail.${format}`,
  };
}
