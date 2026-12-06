import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  max,
  min,
  sql,
} from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  AuditInvocationReader,
  AuditNotice,
  EventLookup,
  EventPageRequest,
  InvocationCounts,
  InvocationFacets,
  InvocationFilter,
  InvocationGroup,
  InvocationLookup,
  InvocationPage,
  InvocationPageRequest,
  InvocationPosition,
  SessionOrigin,
  TimelineEvent,
  TrailName,
} from '@application/audit';
import { TOOL_OUTCOME_STATUSES } from '@domain/audit';
import type { InvocationLine, ToolOutcomeStatus } from '@domain/audit';
import type { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { auditEntries, auditEvents, auditPurges, sessionOrigins } from '@infra/database/schema';
import { runLogged } from '../query-logging';
import { toEntity } from './audit-entry.mapper';
import {
  direction,
  filterConditions,
  groupHas,
  isAnchor,
  isConcluded,
  isConcludedWithDuration,
  isDenial,
  keyColumnOf,
  past,
} from './invocation-sql';

type EntryRow = typeof auditEntries.$inferSelect;

/** The line an order is driven by: what a page needs to find the invocation and resume after it. */
interface DrivingRow {
  readonly seq: number;
  readonly key: string | number | null;
  readonly sessionId: string;
  readonly toolUseId: string | null;
  readonly id: string;
}

/** A line read for a page, with what tells which invocation it belongs to. */
type KeyedLine = InvocationLine & {
  readonly sessionId: string;
  readonly toolUseId: string | null;
  readonly id: string;
};

/** The counts of nothing at all — what an empty aggregate starts from. */
const ZERO_TOTALS = {
  total: 0,
  allowed: 0,
  denied: 0,
  succeeded: 0,
  failed: 0,
  interrupted: 0,
  refused: 0,
};

/** How many sessions of a folder an older line is looked for in, at most. */
const FOLDER_SESSIONS = 1_000;

/** How many sessions the facets offer, the most recent first. */
const FACET_SESSIONS = 200;

/** A ceiling no line reaches — for the counts, which read the trail as it is now. */
const NO_CEILING = Number.MAX_SAFE_INTEGER;

/**
 * The trail read as invocations and facts (plan 14, B-10…B-13).
 *
 * Every query is scoped by the caller, and the order is a keyset — never an offset — over the `seq`
 * of the line it is driven by, under the snapshot's ceiling (D-11). The plan of each one is checked
 * against a hundred thousand lines (S-36, S-155): an index, and a page that stops after `limit + 1`.
 */
@Injectable()
export class DrizzleAuditInvocationReader implements AuditInvocationReader {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async head(userId: UserId): Promise<{ readonly entries: number; readonly events: number }> {
    const [entries, events] = await Promise.all([
      runLogged(
        this.context.logger,
        'audit.head.entries',
        this.context.db
          .select({ seq: max(auditEntries.seq) })
          .from(auditEntries)
          .where(eq(auditEntries.userId, userId.value)),
      ),
      runLogged(
        this.context.logger,
        'audit.head.events',
        this.context.db
          .select({ seq: max(auditEvents.seq) })
          .from(auditEvents)
          .where(eq(auditEvents.userId, userId.value)),
      ),
    ]);

    return { entries: entries[0]?.seq ?? 0, events: events[0]?.seq ?? 0 };
  }

  async noticesSince(
    userId: UserId,
    after: { readonly entries: number; readonly events: number },
    limit: number,
  ): Promise<readonly AuditNotice[]> {
    const [entries, events] = await Promise.all([
      runLogged(
        this.context.logger,
        'audit.noticesSince.entries',
        this.context.db
          .select({ seq: auditEntries.seq, anchor: sql<boolean>`${isAnchor}` })
          .from(auditEntries)
          .where(and(eq(auditEntries.userId, userId.value), gt(auditEntries.seq, after.entries)))
          .orderBy(asc(auditEntries.seq))
          .limit(limit),
      ),
      runLogged(
        this.context.logger,
        'audit.noticesSince.events',
        this.context.db
          .select({ seq: auditEvents.seq })
          .from(auditEvents)
          .where(and(eq(auditEvents.userId, userId.value), gt(auditEvents.seq, after.events)))
          .orderBy(asc(auditEvents.seq))
          .limit(limit),
      ),
    ]);

    return [
      ...entries.map((row): AuditNotice => ({
        source: 'entries',
        seq: row.seq,
        change: row.anchor ? 'new' : 'updated',
      })),
      ...events.map((row): AuditNotice => ({ source: 'events', seq: row.seq, change: 'new' })),
    ];
  }

  async page(request: InvocationPageRequest): Promise<InvocationPage> {
    const driving: DrivingRow[] = [];
    let more = false;
    const keyed = request.sort === 'moment' || request.after?.phase !== 'unkeyed';

    if (keyed) {
      const rows = await this.keyedRows(request, request.limit + 1);
      driving.push(...rows.map((row) => ({ ...row, phase: 'keyed' as const })));
    }

    if (driving.length > request.limit) {
      more = true;
    } else if (request.sort !== 'moment') {
      const wanted = request.limit - driving.length + 1;
      const rows = await this.unkeyedRows(request, wanted, keyed ? null : request.after);
      driving.push(...rows.map((row) => ({ ...row, phase: 'unkeyed' as const })));
      more = driving.length > request.limit;
    }

    const taken = driving.slice(0, request.limit) as (DrivingRow & {
      readonly phase: 'keyed' | 'unkeyed';
    })[];
    const lines = await this.linesOf(request.userId, taken);

    return {
      more,
      groups: taken.map((row): InvocationGroup => ({
        position: { phase: row.phase, key: row.key, seq: row.seq },
        lines: lines
          .filter((line) => groupKeyOf(line) === groupKeyOf(row))
          .map(({ seq, entry, traceId }) => ({ seq, entry, traceId })),
      })),
    };
  }

  async lookup(userId: UserId, entryId: string): Promise<InvocationLookup> {
    const found = await runLogged(
      this.context.logger,
      'audit.invocation.find',
      this.context.db.select().from(auditEntries).where(eq(auditEntries.id, entryId)).limit(1),
    );
    const row = found[0];

    if (row === undefined) {
      return { found: 'none' };
    }
    if (row.userId !== userId.value) {
      return { found: 'others' };
    }
    if (row.toolUseId === null) {
      return { found: 'mine', lines: [lineOf(row)] };
    }

    return this.lookupByToolUse(userId, SessionId.create(row.sessionId), row.toolUseId);
  }

  async lookupByToolUse(
    userId: UserId,
    sessionId: SessionId,
    toolUseId: string,
  ): Promise<InvocationLookup> {
    const rows = await runLogged(
      this.context.logger,
      'audit.invocation.byToolUse',
      this.context.db
        .select()
        .from(auditEntries)
        .where(
          and(eq(auditEntries.sessionId, sessionId.value), eq(auditEntries.toolUseId, toolUseId)),
        ),
    );

    if (rows.length === 0) {
      return { found: 'none' };
    }

    const mine = rows.filter((row) => row.userId === userId.value);
    return mine.length === 0 ? { found: 'others' } : { found: 'mine', lines: mine.map(lineOf) };
  }

  async counts(filter: InvocationFilter): Promise<InvocationCounts> {
    const anchors = and(isAnchor, ...filterConditions(filter, NO_CEILING));
    const outcomeCounts = Object.fromEntries(
      TOOL_OUTCOME_STATUSES.map((status) => [
        status,
        sql<number>`count(*) FILTER (WHERE ${groupHas(
          (column) => sql`${column('decision')} = 'concluded' AND ${column('outcome')} = ${status}`,
          NO_CEILING,
        )})::int`,
      ]),
    ) as Record<ToolOutcomeStatus, SQL<number>>;

    const [totals, byKind, byFolder, unfoldered, owed] = await Promise.all([
      runLogged(
        this.context.logger,
        'audit.counts',
        this.context.db
          .select({
            total: sql<number>`count(*)::int`,
            allowed: sql<number>`count(*) FILTER (WHERE ${groupHas((column) => sql`${column('decision')} = 'allowed'`, NO_CEILING)})::int`,
            denied: sql<number>`count(*) FILTER (WHERE ${groupHas(isDenial, NO_CEILING)})::int`,
            ...outcomeCounts,
          })
          .from(auditEntries)
          .where(anchors),
      ),
      runLogged(
        this.context.logger,
        'audit.counts.kind',
        this.context.db
          .select({ kind: auditEntries.toolKind, count: sql<number>`count(*)::int` })
          .from(auditEntries)
          .where(anchors)
          .groupBy(auditEntries.toolKind),
      ),
      runLogged(
        this.context.logger,
        'audit.counts.folder',
        this.context.db
          .select({
            folder: sql<string>`${auditEntries.workspacePath}`,
            count: sql<number>`count(*)::int`,
          })
          .from(auditEntries)
          .where(and(anchors, isNotNull(auditEntries.workspacePath)))
          .groupBy(auditEntries.workspacePath),
      ),
      this.countBySession(
        'audit.counts.unfoldered',
        and(anchors, isNull(auditEntries.workspacePath)),
      ),
      this.countBySession(
        'audit.counts.owed',
        and(
          anchors,
          eq(auditEntries.tracksOutcome, true),
          sql`NOT ${groupHas(isConcluded, NO_CEILING)}`,
          sql`NOT ${groupHas(isDenial, NO_CEILING)}`,
        ),
      ),
    ]);

    // An aggregate with no GROUP BY is one row, always.
    const total = { ...ZERO_TOTALS, ...totals[0] };
    return {
      total: total.total,
      allowed: total.allowed,
      denied: total.denied,
      outcomes: Object.fromEntries(
        TOOL_OUTCOME_STATUSES.map((status) => [status, total[status]]),
      ) as Record<ToolOutcomeStatus, number>,
      byKind,
      byFolder,
      unfoldered,
      owed,
    };
  }

  /** How many invocations of each session satisfy `where`. */
  private countBySession(
    op: string,
    where: SQL | undefined,
  ): Promise<{ sessionId: string; count: number }[]> {
    return runLogged(
      this.context.logger,
      op,
      this.context.db
        .select({ sessionId: auditEntries.sessionId, count: sql<number>`count(*)::int` })
        .from(auditEntries)
        .where(where)
        .groupBy(auditEntries.sessionId),
    );
  }

  async facets(userId: UserId, from: Date | null, to: Date | null): Promise<InvocationFacets> {
    const anchors = and(
      isAnchor,
      eq(auditEntries.userId, userId.value),
      from === null ? undefined : sql`${auditEntries.at} >= ${from}`,
      to === null ? undefined : sql`${auditEntries.at} < ${to}`,
    );

    const [sessions, tools] = await Promise.all([
      runLogged(
        this.context.logger,
        'audit.facets.sessions',
        this.context.db
          .select({
            sessionId: auditEntries.sessionId,
            folder: max(auditEntries.workspacePath),
            engine: max(auditEntries.engine),
            conversationId: max(auditEntries.conversationId),
            firstAt: sql<Date>`min(${auditEntries.at})`.mapWith(auditEntries.at),
            lastAt: sql<Date>`max(${auditEntries.at})`.mapWith(auditEntries.at),
            count: count(),
          })
          .from(auditEntries)
          .where(anchors)
          .groupBy(auditEntries.sessionId)
          .orderBy(desc(max(auditEntries.at)))
          .limit(FACET_SESSIONS),
      ),
      runLogged(
        this.context.logger,
        'audit.facets.tools',
        this.context.db
          .select({
            kind: auditEntries.toolKind,
            native: auditEntries.toolName,
            engine: max(auditEntries.engine),
            count: count(),
          })
          .from(auditEntries)
          .where(anchors)
          .groupBy(auditEntries.toolKind, auditEntries.toolName),
      ),
    ]);

    return {
      sessions: sessions.map((row) => ({
        sessionId: row.sessionId,
        folder: row.folder,
        engine: row.engine,
        conversationId: row.conversationId,
        firstAt: row.firstAt,
        lastAt: row.lastAt,
        count: row.count,
      })),
      tools,
    };
  }

  async originsOf(sessionIds: readonly string[]): Promise<ReadonlyMap<string, SessionOrigin>> {
    if (sessionIds.length === 0) {
      return new Map();
    }

    // A read of its own, never a join: `session_origins` is another module's (backend/03 · audit).
    const rows = await runLogged(
      this.context.logger,
      'audit.origins',
      this.context.db
        .selectDistinctOn([sessionOrigins.sessionId], {
          sessionId: sessionOrigins.sessionId,
          folder: sessionOrigins.workspacePath,
          engine: sessionOrigins.engine,
          conversationId: sessionOrigins.conversationId,
        })
        .from(sessionOrigins)
        .where(inArray(sessionOrigins.sessionId, [...sessionIds]))
        .orderBy(sessionOrigins.sessionId, asc(sessionOrigins.openedAt)),
    );

    return new Map(
      rows.map((row) => [
        row.sessionId,
        { folder: row.folder, engine: row.engine, conversationId: row.conversationId },
      ]),
    );
  }

  async sessionsIn(folder: string): Promise<readonly string[]> {
    const rows = await runLogged(
      this.context.logger,
      'audit.origins.folder',
      this.context.db
        .selectDistinct({ sessionId: sessionOrigins.sessionId })
        .from(sessionOrigins)
        .where(eq(sessionOrigins.workspacePath, folder))
        .limit(FOLDER_SESSIONS),
    );

    return rows.map((row) => row.sessionId);
  }

  async events(
    request: EventPageRequest,
  ): Promise<{ readonly events: readonly TimelineEvent[]; readonly more: boolean }> {
    const rows = await runLogged(
      this.context.logger,
      'audit.timeline.events',
      this.context.db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.userId, request.userId.value),
            sql`${auditEvents.seq} <= ${request.ceiling}`,
            request.after === null
              ? undefined
              : sql`${auditEvents.seq} ${past(request.order)} ${request.after}`,
            request.from === null ? undefined : sql`${auditEvents.at} >= ${request.from}`,
            request.to === null ? undefined : sql`${auditEvents.at} < ${request.to}`,
            // Only the facts of a session say a folder, by the label they were written with.
            request.folder === null
              ? undefined
              : sql`${auditEvents.kind} LIKE 'session.%' AND ${auditEvents.subjectLabel} = ${request.folder}`,
            request.sessionId === null
              ? undefined
              : sql`${auditEvents.details}->>'sessionId' = ${request.sessionId}`,
          ),
        )
        .orderBy(sql`${auditEvents.seq} ${direction(request.order)}`)
        .limit(request.limit + 1),
    );

    return {
      events: rows.slice(0, request.limit).map(eventOf),
      more: rows.length > request.limit,
    };
  }

  async event(userId: UserId, eventId: string): Promise<EventLookup> {
    const rows = await runLogged(
      this.context.logger,
      'audit.event.find',
      this.context.db.select().from(auditEvents).where(eq(auditEvents.id, eventId)).limit(1),
    );
    const row = rows[0];

    if (row === undefined) {
      return { found: 'none' };
    }
    return row.userId === userId.value
      ? { found: 'mine', event: eventOf(row) }
      : { found: 'others' };
  }

  async lastCutoff(trail: TrailName): Promise<Date | null> {
    const rows = await runLogged(
      this.context.logger,
      'audit.purges.cutoff',
      this.context.db
        .select({ cutoff: max(auditPurges.cutoff) })
        .from(auditPurges)
        .where(eq(auditPurges.trail, trail)),
    );
    return rows[0]?.cutoff ?? null;
  }

  async lastPurgeAt(): Promise<Date | null> {
    const rows = await runLogged(
      this.context.logger,
      'audit.purges.last',
      this.context.db.select({ at: max(auditPurges.at) }).from(auditPurges),
    );
    return rows[0]?.at ?? null;
  }

  async oldestAt(userId: UserId): Promise<Date | null> {
    const rows = await runLogged(
      this.context.logger,
      'audit.oldest',
      this.context.db
        .select({ at: min(auditEntries.at) })
        .from(auditEntries)
        .where(eq(auditEntries.userId, userId.value)),
    );
    return rows[0]?.at ?? null;
  }

  /**
   * The invocations that have the sort's key, in its order, after where the last page stopped. For the
   * moment, every anchor; for the duration, the `concluded` lines that measured one.
   */
  private keyedRows(request: InvocationPageRequest, limit: number): Promise<DrivingRow[]> {
    const key = keyColumnOf(request.sort);
    const byDuration = request.sort === 'duration';
    const after = request.after?.phase === 'keyed' ? request.after : null;
    const order = direction(request.order);
    const conditions: (SQL | undefined)[] = [
      byDuration ? sql`${auditEntries.decision} = 'concluded'` : isAnchor,
      sql`${auditEntries.seq} <= ${request.ceiling}`,
      ...filterConditions(request, request.ceiling, byDuration),
    ];

    if (key === null) {
      conditions.push(
        after === null ? undefined : sql`${auditEntries.seq} ${past(request.order)} ${after.seq}`,
      );
      return this.driving(
        'audit.page.moment',
        conditions,
        sql`${auditEntries.seq} ${order}`,
        null,
        limit,
      );
    }

    conditions.push(sql`${key} IS NOT NULL`);
    conditions.push(
      after === null
        ? undefined
        : sql`(${key}, ${auditEntries.seq}) ${past(request.order)} (${after.key}, ${after.seq})`,
    );
    return this.driving(
      `audit.page.${request.sort}`,
      conditions,
      sql`${key} ${order}, ${auditEntries.seq} ${order}`,
      key,
      limit,
    );
  }

  /** The invocations without the sort's key, at the end of either direction (S-156). */
  private unkeyedRows(
    request: InvocationPageRequest,
    limit: number,
    after: InvocationPosition | null,
  ): Promise<DrivingRow[]> {
    const key = keyColumnOf(request.sort);
    const withoutKey =
      request.sort === 'duration'
        ? sql`NOT ${groupHas(isConcludedWithDuration, request.ceiling)}`
        : sql`${key} IS NULL`;

    return this.driving(
      `audit.page.${request.sort}.unkeyed`,
      [
        isAnchor,
        sql`${auditEntries.seq} <= ${request.ceiling}`,
        withoutKey,
        ...filterConditions(request, request.ceiling),
        after === null ? undefined : sql`${auditEntries.seq} ${past(request.order)} ${after.seq}`,
      ],
      sql`${auditEntries.seq} ${direction(request.order)}`,
      null,
      limit,
    );
  }

  private async driving(
    op: string,
    conditions: readonly (SQL | undefined)[],
    order: SQL,
    key: SQL | null,
    limit: number,
  ): Promise<DrivingRow[]> {
    const rows = await runLogged(
      this.context.logger,
      op,
      this.context.db
        .select({
          seq: auditEntries.seq,
          key: key === null ? sql<null>`NULL` : sql<string | number | null>`${key}`,
          sessionId: auditEntries.sessionId,
          toolUseId: auditEntries.toolUseId,
          id: auditEntries.id,
        })
        .from(auditEntries)
        .where(and(...conditions))
        .orderBy(order)
        .limit(limit),
    );

    return rows.map((row) => ({ ...row, key: keyValueOf(row.key) }));
  }

  /**
   * Every line of each invocation, read now — the snapshot fixes which invocations a page has and in
   * what order; their state is the present one.
   */
  private async linesOf(userId: UserId, rows: readonly DrivingRow[]): Promise<KeyedLine[]> {
    if (rows.length === 0) {
      return [];
    }

    const pairs = rows.filter((row) => row.toolUseId !== null);
    const alone = rows.filter((row) => row.toolUseId === null).map((row) => row.id);
    const which: SQL[] = [];
    if (pairs.length > 0) {
      which.push(
        sql`(${auditEntries.sessionId}, ${auditEntries.toolUseId}) IN (${sql.join(
          pairs.map((row) => sql`(${row.sessionId}, ${row.toolUseId})`),
          sql`, `,
        )})`,
      );
    }
    if (alone.length > 0) {
      which.push(inArray(auditEntries.id, alone));
    }

    const found = await runLogged(
      this.context.logger,
      'audit.page.lines',
      this.context.db
        .select()
        .from(auditEntries)
        .where(and(eq(auditEntries.userId, userId.value), sql`(${sql.join(which, sql` OR `)})`))
        .orderBy(asc(auditEntries.seq)),
    );

    return found.map((row) => ({
      ...lineOf(row),
      sessionId: row.sessionId,
      toolUseId: row.toolUseId,
      id: row.id,
    }));
  }
}

/** The invocation a line belongs to: its pair, or the line itself when it has no `tool_use_id`. */
function groupKeyOf(row: {
  readonly sessionId: string;
  readonly toolUseId: string | null;
  readonly id: string;
}): string {
  return row.toolUseId === null ? `id ${row.id}` : `${row.sessionId} ${row.toolUseId}`;
}

function lineOf(row: EntryRow): InvocationLine {
  return { seq: row.seq, entry: toEntity(row), traceId: row.traceId };
}

/**
 * A key as the cursor keeps it. A duration is a `bigint`, which the driver hands over as text: it goes
 * back into the query as text and is compared as the number it is.
 */
function keyValueOf(value: unknown): string | number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return String(value);
}

function eventOf(row: typeof auditEvents.$inferSelect): TimelineEvent {
  return {
    seq: row.seq,
    id: row.id,
    kind: row.kind,
    subjectId: row.subjectId,
    subjectLabel: row.subjectLabel,
    details: row.details ?? null,
    at: row.at,
  };
}
