import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  BreakdownDimension,
  BreakdownSort,
  TurnSubject,
  UsageScope,
} from '@application/usage';
import type { Granularity } from '@domain/usage';

/**
 * The pieces of SQL every read of the usage tables is built from (plan 16, B-09). The tables are
 * always `usage_turns t` and `usage_turn_models m`, joined on the turn; a filter of models joins
 * only those models, so every sum counts only their shares.
 */

/** `LIKE` without its wildcards: a folder named `a_b%` matches only itself. */
function escapeLike(text: string): string {
  return text.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

/** The join of the models of a turn — only the models filtered on, when there is a filter. */
export function modelsJoin(scope: Pick<UsageScope, 'models'>): SQL {
  return scope.models.length === 0
    ? sql`LEFT JOIN usage_turn_models m ON m.turn_id = t.turn_id`
    : sql`LEFT JOIN usage_turn_models m ON m.turn_id = t.turn_id AND m.model IN ${scope.models}`;
}

/** A folder and its subfolders, by segment: `/a` covers `/a/b`, never `/ab` (D-15). */
export function underFolder(column: SQL, folder: string): SQL {
  const prefix = folder.endsWith('/') ? folder : `${folder}/`;
  return sql`(${column} = ${folder} OR ${column} LIKE ${`${escapeLike(prefix)}%`} ESCAPE '\\')`;
}

/** The `WHERE` of a scope: the user, the period, the folder, the models, the snapshot. */
export function scopeWhere(scope: UsageScope): SQL {
  const conditions: SQL[] = [
    sql`t.user_id = ${scope.userId}`,
    sql`t.completed_at >= ${scope.from}`,
    sql`t.completed_at < ${scope.to}`,
  ];

  if (scope.folder !== null) {
    conditions.push(underFolder(sql`t.workspace_path`, scope.folder));
  }
  if (scope.models.length > 0) {
    conditions.push(sql`m.turn_id IS NOT NULL`);
  }
  if (scope.recordedUpTo !== null) {
    conditions.push(sql`t.recorded_at <= ${scope.recordedUpTo}`);
  }

  return sql.join(conditions, sql` AND `);
}

/**
 * The sums of a group: turns once each, those of known cost apart, every category of token, and
 * the cost of the turns whose cost is known — a turn of unknown cost never adds a guess (S-46).
 */
export const TOTALS_COLUMNS = sql`
  count(DISTINCT t.turn_id)::int AS turns,
  (count(DISTINCT t.turn_id) FILTER (WHERE t.cost_usd IS NOT NULL))::int AS known_cost_turns,
  sum(m.tokens_input)::text AS tokens_input,
  sum(m.tokens_output)::text AS tokens_output,
  sum(m.tokens_cache_read)::text AS tokens_cache_read,
  sum(m.tokens_cache_write)::text AS tokens_cache_write,
  sum(m.tokens_reasoning)::text AS tokens_reasoning,
  sum(m.web_searches)::text AS web_searches,
  coalesce(sum(m.cost_usd) FILTER (WHERE t.cost_usd IS NOT NULL), 0)::text AS cost`;

/** The bucket of a turn, `YYYY-MM-DD` in [timeZone] — a week begins on Monday, as ISO says. */
export function bucketOf(granularity: Granularity, timeZone: string): SQL {
  const unit = sql.raw(`'${granularity}'`);
  return sql`to_char(date_trunc(${unit}, t.completed_at AT TIME ZONE ${timeZone}), 'YYYY-MM-DD')`;
}

/** What one row of a breakdown is, and what else it carries. */
interface DimensionSql {
  readonly key: SQL;
  readonly columns: SQL;
  readonly search: (pattern: string) => SQL;
  readonly only: SQL | null;
}

const MAIN_MODEL = sql`(array_agg(m.model ORDER BY coalesce(m.tokens_output, 0) DESC, m.model) FILTER (WHERE m.model IS NOT NULL))[1]`;

/** The key, the extra columns and the search of each dimension. */
export function dimensionSql(dimension: BreakdownDimension): DimensionSql {
  switch (dimension) {
    case 'folder':
      return {
        key: sql`t.workspace_path`,
        columns: sql`t.workspace_path AS folder, NULL::text AS session_id, NULL::text AS engine, NULL::text AS conversation_id, NULL::text AS model`,
        search: (pattern) => sql`t.workspace_path ILIKE ${pattern}`,
        only: null,
      };
    case 'session':
      return {
        key: sql`t.session_id`,
        columns: sql`max(t.workspace_path) AS folder, t.session_id AS session_id, max(t.engine) AS engine, max(t.conversation_id) AS conversation_id, ${MAIN_MODEL} AS model`,
        search: (pattern) =>
          sql`(t.session_id ILIKE ${pattern} OR t.workspace_path ILIKE ${pattern})`,
        only: null,
      };
    case 'conversation':
      return {
        key: sql`t.engine || ':' || t.conversation_id`,
        columns: sql`max(t.workspace_path) AS folder, NULL::text AS session_id, t.engine AS engine, t.conversation_id AS conversation_id, ${MAIN_MODEL} AS model`,
        search: (pattern) =>
          sql`(t.conversation_id ILIKE ${pattern} OR t.workspace_path ILIKE ${pattern})`,
        only: null,
      };
    case 'model':
      return {
        key: sql`m.model`,
        columns: sql`NULL::text AS folder, NULL::text AS session_id, NULL::text AS engine, NULL::text AS conversation_id, m.model AS model`,
        search: (pattern) => sql`m.model ILIKE ${pattern}`,
        only: sql`m.model IS NOT NULL`,
      };
  }
}

/** The grouping a dimension needs beyond its key. */
export function dimensionGroup(dimension: BreakdownDimension): SQL {
  return dimension === 'conversation'
    ? sql`t.engine, t.conversation_id`
    : dimensionSql(dimension).key;
}

/**
 * The value a breakdown row is sorted by, over the columns of the grouped rows — numeric for every
 * sort but the name, and `-1` where a ratio has no value, so a cursor can always compare to it.
 */
export function sortValue(sort: BreakdownSort): SQL {
  return SORT_VALUES[sort];
}

const SORT_VALUES: Readonly<Record<BreakdownSort, SQL>> = {
  name: sql`key`,
  turns: sql`turns::numeric`,
  inputTokens: sql`coalesce(tokens_input::numeric, 0)`,
  outputTokens: sql`coalesce(tokens_output::numeric, 0)`,
  cacheReadTokens: sql`coalesce(tokens_cache_read::numeric, 0)`,
  cacheWriteTokens: sql`coalesce(tokens_cache_write::numeric, 0)`,
  cacheHit: sql`coalesce(coalesce(tokens_cache_read::numeric, 0) / nullif(coalesce(tokens_input::numeric, 0) + coalesce(tokens_cache_read::numeric, 0) + coalesce(tokens_cache_write::numeric, 0), 0), -1)`,
  cost: sql`cost::numeric`,
  averageCost: sql`coalesce(cost::numeric / nullif(known_cost_turns, 0), -1)`,
  lastActivity: sql`extract(epoch FROM last_activity_at)::numeric`,
};

/** The `WHERE` of one session or one conversation. */
export function subjectWhere(subject: TurnSubject): SQL {
  return subject.kind === 'session'
    ? sql`t.session_id = ${subject.sessionId}`
    : sql`t.engine = ${subject.engine} AND t.conversation_id = ${subject.conversationId}`;
}
