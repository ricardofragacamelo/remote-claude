import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type { InvocationFilter, InvocationSort, SortOrder } from '@application/audit';
import { auditEntries } from '@infra/database/schema';
import { whenPresent } from '../query-logging';

/**
 * The SQL of reading the trail as invocations (plan 14, B-10…B-12) — fragments, built from the
 * filter, that the reader puts together.
 *
 * Every fragment names the outer line by the table (`audit_entries`) and the lines of the same
 * invocation by an alias of their own, so a fragment can be reused in the select of a page, of a
 * count and of a facet without a join between two modules' tables.
 */

/** A column of the line the query is driven by. */
const A = auditEntries;

/** A column of a line of the same invocation, inside a sub-select aliased `g`. */
function inGroup(name: string): SQL {
  return sql.raw(`g.${name}`);
}

/** A column of the outer line, written as the table names it. */
function outer(name: string): SQL {
  return sql.raw(`"audit_entries"."${name}"`);
}

/** A condition that can be said of the outer line and of a line of its invocation alike. */
export type LineCondition = (column: (name: string) => SQL) => SQL;

/**
 * The outer line is the **anchor** of its invocation: the oldest line that survived (S-30). A line
 * without a `tool_use_id` is an invocation of its own (S-29). The sub-select walks the unique index
 * `(session_id, tool_use_id, decision)`.
 */
export const isAnchor: SQL = sql`(${A.toolUseId} IS NULL OR NOT EXISTS (
  SELECT 1 FROM audit_entries p
  WHERE p.session_id = ${A.sessionId} AND p.tool_use_id = ${A.toolUseId} AND p.seq < ${A.seq}))`;

/**
 * Whether some line of the outer line's invocation, up to the ceiling, satisfies `condition` — the
 * line itself, when it is an invocation alone.
 */
export function groupHas(condition: LineCondition, ceiling: number): SQL {
  return sql`(CASE WHEN ${A.toolUseId} IS NULL THEN ${condition(outer)} ELSE EXISTS (
    SELECT 1 FROM audit_entries g
    WHERE g.session_id = ${A.sessionId} AND g.tool_use_id = ${A.toolUseId}
      AND g.seq <= ${ceiling} AND ${condition(inGroup)}) END)`;
}

const isDecided =
  (decision: 'allowed' | 'denied'): LineCondition =>
  (column) =>
    sql`${column('decision')} = ${decision}`;

const isConcludedAs =
  (status: string): LineCondition =>
  (column) =>
    sql`${column('decision')} = 'concluded' AND ${column('outcome')} = ${status}`;

export const isConcluded: LineCondition = (column) => sql`${column('decision')} = 'concluded'`;

export const isConcludedWithDuration: LineCondition = (column) =>
  sql`${column('decision')} = 'concluded' AND ${column('duration_ms')} IS NOT NULL`;

export const isDecision: LineCondition = (column) =>
  sql`${column('decision')} IN ('allowed', 'denied')`;

export const isDenial: LineCondition = isDecided('denied');

/** `%`, `_` and `\` of a search are themselves, never a wildcard (S-66). */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

/** The search, in the input of the outer line — what the trigram index serves (D-08). */
function searchedHere(search: string): SQL {
  return sql`(${A.input}::text ILIKE ${likePattern(search)} ESCAPE '\\')`;
}

/** The search, in the input of any line of the invocation — for an order driven by its outcome. */
function searchedInGroup(search: string, ceiling: number): SQL {
  return groupHas(
    (column) =>
      sql`${column('decision')} <> 'concluded' AND ${column('input')}::text ILIKE ${likePattern(search)} ESCAPE '\\'`,
    ceiling,
  );
}

/** The decisions asked for, any of them (S-37 with the outcomes). */
function decisionsOf(filter: InvocationFilter, ceiling: number): SQL | null {
  if (filter.decisions.length === 0) {
    return null;
  }

  const any = filter.decisions.map((decision) =>
    decision === 'notAsked'
      ? sql`NOT ${groupHas(isDecision, ceiling)}`
      : groupHas(isDecided(decision), ceiling),
  );
  return sql`(${sql.join(any, sql` OR `)})`;
}

/** The outcomes asked for, any of them; `none` is an invocation without a `concluded` line. */
function outcomesOf(filter: InvocationFilter, ceiling: number): SQL | null {
  if (filter.outcomes.length === 0) {
    return null;
  }

  const any = filter.outcomes.map((outcome) =>
    outcome === 'none'
      ? sql`NOT ${groupHas(isConcluded, ceiling)}`
      : groupHas(isConcludedAs(outcome), ceiling),
  );
  return sql`(${sql.join(any, sql` OR `)})`;
}

/** The folder: recorded with the line, or — on an older line — its session's origin (S-23). */
function folderOf(filter: InvocationFilter): SQL | null {
  if (filter.folder === null) {
    return null;
  }

  if (filter.folderSessions.length === 0) {
    return sql`${A.workspacePath} = ${filter.folder}`;
  }

  const sessions = sql.join(
    filter.folderSessions.map((session) => sql`${session}`),
    sql`, `,
  );
  return sql`(${A.workspacePath} = ${filter.folder} OR (${A.workspacePath} IS NULL AND ${A.sessionId} IN (${sessions})))`;
}

/**
 * Every condition of the filter, said of the line the order is driven by.
 *
 * @param searchInGroup whether the driving line carries no input of its own — the `concluded` line
 *   of the order by duration — and the search has to look in its invocation
 */
export function filterConditions(
  filter: InvocationFilter,
  ceiling: number,
  searchInGroup = false,
): SQL[] {
  const searched = (search: string): SQL =>
    searchInGroup ? searchedInGroup(search, ceiling) : searchedHere(search);
  const conditions: (SQL | null)[] = [
    sql`${A.userId} = ${filter.userId.value}`,
    whenPresent(filter.sessionId, (sessionId) => sql`${A.sessionId} = ${sessionId.value}`),
    folderOf(filter),
    whenPresent(filter.kind, (kind) => sql`${A.toolKind} = ${kind}`),
    whenPresent(filter.tool, (tool) => sql`${A.toolName} = ${tool}`),
    whenPresent(filter.from, (from) => sql`${A.at} >= ${from}`),
    whenPresent(filter.to, (to) => sql`${A.at} < ${to}`),
    whenPresent(filter.toolUseId, (toolUseId) => sql`${A.toolUseId} = ${toolUseId}`),
    whenPresent(filter.ruleId, (ruleId) =>
      groupHas((column) => sql`${column('rule_id')} = ${ruleId}`, ceiling),
    ),
    whenPresent(filter.search, searched),
    decisionsOf(filter, ceiling),
    outcomesOf(filter, ceiling),
  ];

  return conditions.filter((condition): condition is SQL => condition !== null);
}

/** The key column of a sort, on the line it is driven by. `null` for the moment: `seq` alone. */
export function keyColumnOf(sort: InvocationSort): SQL | null {
  switch (sort) {
    case 'kind':
      return sql`${A.toolKind}`;
    case 'folder':
      return sql`${A.workspacePath}`;
    case 'duration':
      return sql`${A.durationMs}`;
    default:
      return null;
  }
}

/** `<` going down, `>` going up — the keyset of either direction. */
export function past(order: SortOrder): SQL {
  return order === 'desc' ? sql.raw('<') : sql.raw('>');
}

export function direction(order: SortOrder): SQL {
  return order === 'desc' ? sql.raw('DESC') : sql.raw('ASC');
}
