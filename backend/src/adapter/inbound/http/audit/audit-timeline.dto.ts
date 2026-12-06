import { z } from 'zod';

import type {
  AuditEventDetailPayload,
  AuditFacetsPayload,
  AuditInvocationDetailPayload,
  AuditSummaryPayload,
  AuditTimelinePagePayload,
} from '@remote-claude/contracts';

import {
  decodeTimelineCursor,
  DECISION_FILTERS,
  encodeHead,
  encodeTimelineCursor,
  INVOCATION_SORTS,
  OUTCOME_FILTERS,
  SORT_ORDERS,
} from '@application/audit';
import type {
  AuditFacets,
  AuditSummary,
  InvocationDetail,
  InvocationFilter,
  InvocationView,
  TimelineCursor,
  TimelineEvent,
  TimelinePage,
  TimelineRequest,
  TimelineTypes,
} from '@application/audit';
import type { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './audit.dto';
import { toEventFactDto } from './audit-events.dto';

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** A comma-separated list of known values, each once at most. */
function listOf<const T extends readonly [string, ...string[]]>(values: T) {
  return z
    .string()
    .max(200)
    .transform((text) => [...new Set(text.split(',').filter((value) => value !== ''))])
    .pipe(z.array(z.enum(values)));
}

const instant = z.iso.datetime({ offset: true });

/** The filters every reading of the trail takes (plan 14, B-03). */
/** The fields of the filter every reading of the trail takes — the list, the summary, the export. */
export const auditFilterFields = {
  sessionId: z.string().regex(ULID).optional(),
  folder: z.string().min(1).max(4_096).optional(),
  kind: z
    .string()
    .regex(/^[a-z]+(?:\.[a-z]+)*$/)
    .max(64)
    .optional(),
  tool: z.string().min(1).max(256).optional(),
  decision: listOf(DECISION_FILTERS).optional(),
  outcome: listOf(OUTCOME_FILTERS).optional(),
  // A term under three characters matches half the trail and no index serves it (S-64).
  q: z.string().min(3).max(200).optional(),
  from: instant.optional(),
  to: instant.optional(),
  toolUseId: z.string().min(1).max(128).optional(),
  ruleId: z.string().min(1).max(64).optional(),
};

/** A window that ends before it starts is the client's mistake, and an empty page would hide it. */
export function periodInOrder(query: {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}): boolean {
  return (
    query.from === undefined ||
    query.to === undefined ||
    Date.parse(query.from) <= Date.parse(query.to)
  );
}

/** The refusal of a period that ends before it starts. */
export const PERIOD_REFUSAL = { path: ['to'], message: 'the period ends before it starts' };

export const auditFilterQuerySchema = z
  .object(auditFilterFields)
  .refine(periodInOrder, PERIOD_REFUSAL);
export type AuditFilterQuery = z.infer<typeof auditFilterQuerySchema>;

export const auditTimelineQuerySchema = z
  .object({
    ...auditFilterFields,
    types: listOf(['invocations', 'events']).optional(),
    sort: z.enum(INVOCATION_SORTS).optional(),
    order: z.enum(SORT_ORDERS).optional(),
    cursor: z.string().min(1).max(8_192).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
  })
  .refine(periodInOrder, PERIOD_REFUSAL);
export type AuditTimelineQuery = z.infer<typeof auditTimelineQuerySchema>;

export const auditFacetsQuerySchema = z
  .object({ from: instant.optional(), to: instant.optional() })
  .refine(periodInOrder, PERIOD_REFUSAL);
export type AuditFacetsQuery = z.infer<typeof auditFacetsQuerySchema>;

export const invocationByToolUseQuerySchema = z.object({
  sessionId: z.string().regex(ULID),
  toolUseId: z.string().min(1).max(128),
});
export type InvocationByToolUseQuery = z.infer<typeof invocationByToolUseQuerySchema>;

/** An id of a line or a fact — a ULID, or the request is the client's mistake (S-60). */
export const auditIdSchema = z.string().regex(ULID);

/** The filter of a query, as the use cases read it. */
export function filterOf(
  query: AuditFilterQuery,
  userId: UserId,
): Omit<InvocationFilter, 'folderSessions'> {
  return {
    userId,
    sessionId: mapped(query.sessionId, (id) => SessionId.create(id)),
    folder: mapped(query.folder, String),
    kind: mapped(query.kind, String),
    tool: mapped(query.tool, String),
    decisions: query.decision ?? [],
    outcomes: query.outcome ?? [],
    search: mapped(query.q, String),
    from: mapped(query.from, (from) => new Date(from)),
    to: mapped(query.to, (to) => new Date(to)),
    toolUseId: mapped(query.toolUseId, String),
    ruleId: mapped(query.ruleId, String),
  };
}

/** A field of the query, turned into what the use case reads — `null` when it was not sent. */
function mapped<T, R>(value: T | undefined, map: (value: T) => R): R | null {
  return value === undefined ? null : map(value);
}

/**
 * The page asked for, its cursor checked against the sort it is reused with — a half that does not
 * decode, or a cursor of another sort, is `INVALID_INPUT` (S-48, S-157).
 */
export function timelineRequestOf(query: AuditTimelineQuery, userId: UserId): TimelineRequest {
  const types: TimelineTypes = {
    invocations: query.types === undefined || query.types.includes('invocations'),
    events: query.types === undefined || query.types.includes('events'),
  };
  const sort = query.sort ?? 'moment';
  const order = query.order ?? 'desc';

  return {
    ...filterOf(query, userId),
    types,
    sort,
    order,
    cursor: query.cursor === undefined ? null : cursorOf(query.cursor, { sort, order, types }),
    limit: query.limit ?? DEFAULT_PAGE_SIZE,
  };
}

function cursorOf(
  text: string,
  expected: Pick<TimelineCursor, 'sort' | 'order' | 'types'>,
): TimelineCursor {
  const decoded = decodeTimelineCursor(text, expected);

  if (decoded === 'malformed' || decoded === 'otherSort') {
    throw new InputValidationError([
      { field: 'cursor', rule: decoded === 'malformed' ? 'invalidCursor' : 'cursorOfAnotherSort' },
    ]);
  }

  return decoded;
}

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

export function toInvocationDto(
  view: InvocationView,
): AuditTimelinePagePayload['items'][number]['invocation'] & object {
  return {
    id: view.id,
    sessionId: view.sessionId,
    toolUseId: view.toolUseId,
    kind: view.tool.kind,
    label: { messageKey: view.tool.label.messageKey, params: { ...view.tool.label.params } },
    subject: { ...view.tool.subject },
    origin: { engine: view.tool.origin.engine, native: view.tool.origin.native },
    input: view.input,
    at: view.at.toISOString(),
    folder: view.folder,
    folderRecorded: view.folderRecorded,
    conversation:
      view.conversation === null
        ? null
        : { engine: view.conversation.engine.value, id: view.conversation.id },
    promptId: view.promptId,
    decision: { ...view.decision, at: iso(view.decision.at) },
    outcome: { ...view.outcome, at: iso(view.outcome.at) },
    partial: view.partial,
    traceId: view.traceId,
  };
}

export function toEventDto(event: TimelineEvent): AuditEventDetailPayload['event'] {
  return toEventFactDto(event);
}

export function toTimelinePageDto(page: TimelinePage): AuditTimelinePagePayload {
  return {
    items: page.items.map((item) =>
      item.type === 'invocation'
        ? { type: 'invocation', invocation: toInvocationDto(item.invocation) }
        : { type: 'event', event: toEventDto(item.event) },
    ),
    nextCursor: page.next === null ? null : encodeTimelineCursor(page.next),
    head: encodeHead(page.head),
  };
}

export function toInvocationDetailDto(detail: InvocationDetail): AuditInvocationDetailPayload {
  return {
    invocation: toInvocationDto(detail.invocation),
    steps: detail.steps.map((step) => ({
      ...step,
      at: step.at.toISOString(),
      outcome: step.outcome === null ? null : { ...step.outcome },
    })),
    sessionLive: detail.sessionLive,
  };
}

export function toSummaryDto(summary: AuditSummary): AuditSummaryPayload {
  return {
    ...summary,
    byDecision: { ...summary.byDecision },
    byOutcome: { ...summary.byOutcome },
    byKind: summary.byKind.map((entry) => ({ ...entry })),
    byFolder: summary.byFolder.map((entry) => ({ ...entry })),
    oldestAvailable: iso(summary.oldestAvailable),
    lastPurgeAt: iso(summary.lastPurgeAt),
  };
}

export function toFacetsDto(facets: AuditFacets): AuditFacetsPayload {
  return {
    sessions: facets.sessions.map((session) => ({
      sessionId: session.sessionId,
      folder: session.folder,
      title: session.title,
      conversation:
        session.conversation === null
          ? null
          : { engine: session.conversation.engine.value, id: session.conversation.id },
      firstAt: session.firstAt.toISOString(),
      lastAt: session.lastAt.toISOString(),
      count: session.count,
    })),
    kinds: facets.kinds.map((kind) => ({
      kind: kind.kind,
      count: kind.count,
      tools: kind.tools.map((tool) => ({
        native: tool.native,
        engine: tool.engine,
        label: { messageKey: tool.label.messageKey, params: { ...tool.label.params } },
        count: tool.count,
      })),
    })),
    folders: facets.folders.map((folder) => ({ ...folder })),
  };
}
