import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  BreakdownRequest,
  BreakdownRow,
  ExportLevel,
  ExportRow,
  SeriesSums,
  SubjectSummary,
  TurnsBefore,
  TurnSubject,
  UsageRepository,
  UsageScope,
  UsageTotals,
} from '@application/usage';
import type { Granularity, UsageTurn } from '@domain/usage';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { usageTurnModels, usageTurns } from '@infra/database/schema';
import { describedBy, runLogged } from '../query-logging';
import {
  bucketOf,
  dimensionGroup,
  dimensionSql,
  modelsJoin,
  scopeWhere,
  sortValue,
  subjectWhere,
  TOTALS_COLUMNS,
} from './usage-sql';
import { totalsOf, turnOf } from './usage-rows';
import type { TotalsRow, TurnRow } from './usage-rows';

/** How many rows of an export are read from the database at a time. */
export const EXPORT_PAGE_ROWS = 1_000;

const TURN_COLUMNS = sql`t.turn_id, t.user_id, t.session_id, t.engine, t.conversation_id,
  t.workspace_path, t.completed_at, t.duration_ms, t.duration_api_ms, t.num_turns, t.outcome,
  t.cost_usd::text AS cost_usd, t.cost_basis, t.engine_baseline,
  coalesce(json_agg(json_build_object(
    'model', m.model, 'canonical_model', m.canonical_model,
    'tokens_input', m.tokens_input, 'tokens_output', m.tokens_output,
    'tokens_cache_read', m.tokens_cache_read, 'tokens_cache_write', m.tokens_cache_write,
    'tokens_reasoning', m.tokens_reasoning, 'web_searches', m.web_searches,
    'cost_usd', m.cost_usd::text, 'price_basis', m.price_basis
  ) ORDER BY m.model) FILTER (WHERE m.model IS NOT NULL), '[]') AS models`;

interface BreakdownDbRow extends TotalsRow {
  readonly key: string;
  readonly folder: string | null;
  readonly session_id: string | null;
  readonly engine: string | null;
  readonly conversation_id: string | null;
  readonly model: string | null;
  readonly started_at: Date | string | null;
  readonly last_activity_at: Date | string;
  readonly sort_value: string;
}

interface ExportDbRow extends TotalsRow {
  readonly completed_at: Date | string | null;
  readonly day: string | null;
  readonly turn_id: string | null;
  readonly session_id: string | null;
  readonly engine: string | null;
  readonly conversation_id: string | null;
  readonly folder: string;
  readonly model: string;
  readonly outcome: string | null;
  readonly cost_basis: string | null;
  readonly turn_cost: string | null;
}

/**
 * The usage tables, in PostgreSQL (plan 16, B-08, B-09).
 *
 * A turn is written with its models in one transaction, `ON CONFLICT (turn_id) DO NOTHING` — the
 * same turn delivered twice leaves one row and writes no model twice (S-27), and a failure writing
 * the models undoes the turn (S-30). There is no counter to update: the sums are made on read, so two
 * sessions finishing at the same instant never compete for a row (S-28, S-29).
 */
@Injectable()
export class DrizzleUsageRepository implements UsageRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async record(turn: UsageTurn): Promise<boolean> {
    return this.context.db.transaction(async (tx) => {
      const inserted = await runLogged(
        this.context.logger,
        'usage.recordTurn',
        tx
          .insert(usageTurns)
          .values({
            turnId: turn.turnId,
            userId: turn.userId,
            sessionId: turn.sessionId,
            engine: turn.engine,
            conversationId: turn.conversationId,
            workspacePath: turn.workspacePath,
            completedAt: turn.completedAt,
            durationMs: turn.durationMs,
            durationApiMs: turn.durationApiMs,
            numTurns: turn.numTurns,
            outcome: turn.outcome,
            costUsd: turn.cost?.toDecimal() ?? null,
            costBasis: turn.costBasis,
            engineBaseline: turn.engineBaseline === null ? null : { ...turn.engineBaseline },
            recordedAt: this.context.clock.now(),
          })
          .onConflictDoNothing({ target: usageTurns.turnId })
          .returning({ turnId: usageTurns.turnId }),
      );

      if (inserted.length === 0 || turn.models.length === 0) {
        return inserted.length > 0;
      }

      await runLogged(
        this.context.logger,
        'usage.recordModels',
        tx.insert(usageTurnModels).values(
          turn.models.map((model) => ({
            turnId: turn.turnId,
            model: model.model,
            canonicalModel: model.canonicalModel,
            inputTokens: model.tokens.inputTokens ?? null,
            outputTokens: model.tokens.outputTokens ?? null,
            cacheReadTokens: model.tokens.cacheReadTokens ?? null,
            cacheWriteTokens: model.tokens.cacheWriteTokens ?? null,
            reasoningTokens: model.tokens.reasoningTokens ?? null,
            webSearches: model.tokens.webSearches ?? null,
            costUsd: model.cost?.toDecimal() ?? null,
            priceBasis: model.priceBasis,
          })),
        ),
      );

      return true;
    });
  }

  async latestBaseline(
    engine: string,
    conversationId: string,
  ): Promise<Readonly<Record<string, unknown>> | null> {
    const rows = await runLogged(
      this.context.logger,
      'usage.latestBaseline',
      this.context.db
        .select({ baseline: usageTurns.engineBaseline })
        .from(usageTurns)
        .where(
          and(
            eq(usageTurns.engine, engine),
            eq(usageTurns.conversationId, conversationId),
            isNotNull(usageTurns.engineBaseline),
          ),
        )
        .orderBy(desc(usageTurns.completedAt))
        .limit(1),
    );

    return rows[0]?.baseline ?? null;
  }

  async totals(scope: UsageScope): Promise<UsageTotals> {
    const [row] = await this.rows<TotalsRow>(
      'usage.totals',
      sql`SELECT ${TOTALS_COLUMNS} FROM usage_turns t ${modelsJoin(scope)} WHERE ${scopeWhere(scope)}`,
    );
    return totalsOf(row as TotalsRow);
  }

  async series(scope: UsageScope, timeZone: string, granularity: Granularity): Promise<SeriesSums> {
    const rows = await this.rows<
      TotalsRow & { bucket: string; model: string | null; whole: number }
    >(
      'usage.series',
      // The bucket is computed once, in the subquery: repeated in the grouping it would be a second
      // expression with parameters of its own, and PostgreSQL would not see it as the same one.
      sql`SELECT t.bucket AS bucket, m.model AS model, grouping(m.model) AS whole, ${TOTALS_COLUMNS}
          FROM (SELECT *, ${bucketOf(granularity, timeZone)} AS bucket FROM usage_turns t) t
            ${modelsJoin(scope)}
          WHERE ${scopeWhere(scope)}
          GROUP BY GROUPING SETS ((t.bucket, m.model), (t.bucket))
          ORDER BY 1`,
    );

    return {
      cells: rows
        .filter((row) => Number(row.whole) === 0 && row.model !== null)
        .map((row) => ({ bucket: row.bucket, model: row.model ?? '', totals: totalsOf(row) })),
      buckets: rows
        .filter((row) => Number(row.whole) === 1)
        .map((row) => ({ bucket: row.bucket, totals: totalsOf(row) })),
    };
  }

  async breakdown(scope: UsageScope, request: BreakdownRequest): Promise<readonly BreakdownRow[]> {
    const dimension = dimensionSql(request.dimension);
    const where: SQL[] = [scopeWhere(scope)];
    if (dimension.only !== null) {
      where.push(dimension.only);
    }
    if (request.search !== null) {
      where.push(dimension.search(`%${request.search}%`));
    }

    const descending = request.order === 'desc';
    const direction = sql.raw(descending ? 'DESC' : 'ASC');
    const after =
      request.after === null
        ? sql`TRUE`
        : request.sort === 'name'
          ? sql`(sort_value, key) ${sql.raw(descending ? '<' : '>')} (${String(request.after.value)}, ${request.after.key})`
          : sql`(sort_value, key) ${sql.raw(descending ? '<' : '>')} (${String(request.after.value)}::numeric, ${request.after.key})`;

    const rows = await this.rows<BreakdownDbRow>(
      'usage.breakdown',
      sql`WITH grouped AS (
            SELECT ${dimension.key} AS key, ${dimension.columns},
              min(t.completed_at) AS started_at, max(t.completed_at) AS last_activity_at,
              ${TOTALS_COLUMNS}
            FROM usage_turns t ${modelsJoin(scope)}
            WHERE ${sql.join(where, sql` AND `)}
            GROUP BY ${dimensionGroup(request.dimension)}
          ), sorted AS (
            SELECT *, ${sortValue(request.sort)} AS sort_value FROM grouped
          )
          SELECT *, sort_value::text AS sort_value FROM sorted
          WHERE ${after}
          ORDER BY sorted.sort_value ${direction}, key ${direction}
          LIMIT ${request.limit + 1}`,
    );

    return rows.map((row) => ({
      key: row.key,
      folder: row.folder,
      sessionId: row.session_id,
      engine: row.engine,
      conversationId: row.conversation_id,
      model: row.model,
      startedAt: row.started_at === null ? null : new Date(row.started_at),
      lastActivityAt: new Date(row.last_activity_at),
      totals: totalsOf(row),
      sortValue: row.sort_value,
    }));
  }

  async facets(
    scope: UsageScope,
  ): Promise<{ readonly models: readonly string[]; readonly folders: readonly string[] }> {
    const rows = await this.rows<{ kind: 'model' | 'folder'; value: string }>(
      'usage.facets',
      sql`SELECT DISTINCT 'model' AS kind, m.model AS value
            FROM usage_turns t JOIN usage_turn_models m ON m.turn_id = t.turn_id
            WHERE ${scopeWhere(scope)}
          UNION
          SELECT DISTINCT 'folder' AS kind, t.workspace_path AS value
            FROM usage_turns t WHERE ${scopeWhere({ ...scope, models: [] })}
          ORDER BY 1, 2`,
    );

    return {
      models: rows.filter((row) => row.kind === 'model').map((row) => row.value),
      folders: rows.filter((row) => row.kind === 'folder').map((row) => row.value),
    };
  }

  async ownersOf(subject: TurnSubject): Promise<readonly string[]> {
    const rows = await this.rows<{ user_id: string }>(
      'usage.ownersOf',
      sql`SELECT DISTINCT t.user_id FROM usage_turns t WHERE ${subjectWhere(subject)} ORDER BY 1`,
    );
    return rows.map((row) => row.user_id);
  }

  async subject(subject: TurnSubject, userId: string): Promise<SubjectSummary | null> {
    const [row] = await this.rows<
      TotalsRow & {
        session_id: string;
        engine: string;
        conversation_id: string;
        folders: string[];
        models: string[] | null;
        started_at: Date | string | null;
        ended_at: Date | string | null;
      }
    >(
      'usage.subject',
      sql`SELECT max(t.session_id) AS session_id, max(t.engine) AS engine,
            max(t.conversation_id) AS conversation_id,
            array_agg(DISTINCT t.workspace_path) AS folders,
            array_agg(DISTINCT m.model) FILTER (WHERE m.model IS NOT NULL) AS models,
            min(t.completed_at) AS started_at, max(t.completed_at) AS ended_at, ${TOTALS_COLUMNS}
          FROM usage_turns t LEFT JOIN usage_turn_models m ON m.turn_id = t.turn_id
          WHERE ${subjectWhere(subject)} AND t.user_id = ${userId}`,
    );

    if (row === undefined || row.started_at === null || row.ended_at === null) {
      return null;
    }

    return {
      sessionId: subject.kind === 'session' ? row.session_id : null,
      engine: row.engine,
      conversationId: row.conversation_id,
      folders: row.folders,
      models: row.models ?? [],
      startedAt: new Date(row.started_at),
      endedAt: new Date(row.ended_at),
      totals: totalsOf(row),
    };
  }

  async turns(
    subject: TurnSubject,
    userId: string,
    before: TurnsBefore | null,
    limit: number,
  ): Promise<readonly UsageTurn[]> {
    const page =
      before === null
        ? sql`TRUE`
        : sql`(t.completed_at, t.turn_id) < (${before.completedAt}, ${before.turnId})`;
    const rows = await this.rows<TurnRow>(
      'usage.turns',
      sql`SELECT ${TURN_COLUMNS}
          FROM usage_turns t LEFT JOIN usage_turn_models m ON m.turn_id = t.turn_id
          WHERE ${subjectWhere(subject)} AND t.user_id = ${userId} AND ${page}
          GROUP BY t.turn_id
          ORDER BY t.completed_at DESC, t.turn_id DESC
          LIMIT ${limit + 1}`,
    );
    return rows.map(turnOf);
  }

  async exportCount(scope: UsageScope, level: ExportLevel, timeZone: string): Promise<number> {
    const [row] = await this.rows<{ count: number }>(
      'usage.exportCount',
      sql`SELECT count(*)::int AS count FROM (${this.exportQuery(scope, level, timeZone)}) q`,
    );
    return Number(row?.count ?? 0);
  }

  async *exportRows(
    scope: UsageScope,
    level: ExportLevel,
    timeZone: string,
  ): AsyncIterable<ExportRow> {
    // The rows of the export are those recorded when it began: a turn written while it streams
    // neither shifts a page nor enters halfway (S-52).
    const frozen: UsageScope = {
      ...scope,
      recordedUpTo: scope.recordedUpTo ?? this.context.clock.now(),
    };
    let offset = 0;

    for (;;) {
      const rows = await this.rows<ExportDbRow>(
        'usage.exportPage',
        sql`${this.exportQuery(frozen, level, timeZone)} LIMIT ${EXPORT_PAGE_ROWS} OFFSET ${offset}`,
      );

      for (const row of rows) {
        yield exportRowOf(row);
      }

      if (rows.length < EXPORT_PAGE_ROWS) {
        return;
      }
      offset += EXPORT_PAGE_ROWS;
    }
  }

  async purgeBefore(cutoff: Date, batch: number): Promise<number> {
    const result = await runLogged(
      this.context.logger,
      'usage.purge',
      describedBy(
        this.context.db.execute(
          sql`DELETE FROM usage_turns WHERE turn_id IN (
                SELECT turn_id FROM usage_turns WHERE completed_at < ${cutoff}
                ORDER BY completed_at LIMIT ${batch})`,
        ),
      ),
    );
    return result.rowCount ?? 0;
  }

  /** The rows of an export, ordered, without a page. */
  private exportQuery(scope: UsageScope, level: ExportLevel, timeZone: string): SQL {
    return level === 'turn'
      ? sql`SELECT t.completed_at AS completed_at, NULL::text AS day, t.turn_id, t.session_id,
              t.engine, t.conversation_id, t.workspace_path AS folder, coalesce(m.model, '') AS model,
              t.outcome, t.cost_basis, t.cost_usd::text AS turn_cost, ${TOTALS_COLUMNS}
            FROM usage_turns t ${modelsJoin(scope)}
            WHERE ${scopeWhere(scope)}
            GROUP BY t.turn_id, m.model
            ORDER BY t.completed_at, t.turn_id, model`
      : sql`SELECT NULL::timestamptz AS completed_at, ${bucketOf('day', timeZone)} AS day,
              NULL::text AS turn_id, NULL::text AS session_id, NULL::text AS engine,
              NULL::text AS conversation_id, t.workspace_path AS folder, coalesce(m.model, '') AS model,
              NULL::text AS outcome, NULL::text AS cost_basis, NULL::text AS turn_cost, ${TOTALS_COLUMNS}
            FROM usage_turns t ${modelsJoin(scope)}
            WHERE ${scopeWhere(scope)}
            GROUP BY 2, t.workspace_path, coalesce(m.model, '')
            ORDER BY 2, t.workspace_path, 8`;
  }

  private async rows<T>(op: string, query: SQL): Promise<T[]> {
    const result = await runLogged(
      this.context.logger,
      op,
      describedBy(this.context.db.execute(query)),
    );
    return result.rows as T[];
  }
}

/** One row of the export query as an {@link ExportRow}. */
function exportRowOf(row: ExportDbRow): ExportRow {
  const totals = totalsOf(row);
  return {
    completedAt: row.completed_at === null ? null : new Date(row.completed_at),
    day: row.day,
    turnId: row.turn_id,
    sessionId: row.session_id,
    engine: row.engine,
    conversationId: row.conversation_id,
    folder: row.folder,
    model: row.model,
    outcome: row.outcome,
    costBasis: row.cost_basis,
    turns: totals.turns,
    tokens: totals.tokens,
    cost: row.day === null && row.turn_cost === null ? null : totals.cost,
  };
}
