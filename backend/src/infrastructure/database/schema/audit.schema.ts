import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { desc, sql } from 'drizzle-orm';

import { invocationColumns, keysetIndexes, trailColumns } from './columns';

/**
 * The `audit_entries` table.
 *
 * It breaks two of the schema conventions, and both on purpose.
 *
 * **It has a `seq` beside its `id`.** The identifier stays the primary key; the sequence exists
 * because
 * the paginated query needs an ordering that is total and monotonic, and `at` is neither — two
 * entries land in the same millisecond, and the clock of the machine can be set back. `at`
 * filters, `seq` orders, and the indexes follow the ordering rather than the timestamp.
 *
 * The identifier is a ULID in a `text` column rather than a `uuid` with a database default, for
 * the same reason the other tables here do it: the id is minted by the domain's `IdGenerator`, so
 * a default on this side would mean the database decides who the entry is.
 *
 * **It is protected by a trigger, not by a convention.** See the migration: `UPDATE` always
 * aborts, `DELETE` aborts inside the ninety-day floor. That makes append-only a property of the
 * database instead of a promise of the code — the one that survives a bug of ours, a distracted
 * migration or a `DELETE` typed by hand.
 *
 * See docs/architecture/backend/05-persistence.md#a-trilha-de-auditoria.
 */
export const auditEntries = pgTable(
  'audit_entries',
  {
    id: text('id').primaryKey(),
    ...invocationColumns,
    decision: text('decision').notNull(),
    deviceId: text('device_id'),
    ip: text('ip'),
    /**
     * The trace in scope when the entry was written — the turn's, or the answer's. Stamped by the
     * repository from the context, never by the domain, which does not know observability exists.
     */
    traceId: text('trace_id'),
    // The verdict of a decision entry, null on every `recorded` one. Written with the entry rather
    // than joined from `permission_requests` at read time: the question "who authorised this?" is
    // answered by this table alone (D-15).
    requestId: text('request_id'),
    auto: boolean('auto'),
    ruleId: text('rule_id'),
    scope: text('scope'),
    resolvedBy: text('resolved_by'),
    resolvedFrom: text('resolved_from'),
    // The device the answer came from — part of the verdict, null on the browser's, on nobody's and
    // on every `recorded` entry (plan 17, D-08). No foreign key: the trail outlives the device row.
    resolvedByDeviceId: text('resolved_by_device_id'),
    // How the invocation ended — on the `concluded` line only, never its output (plan 14, D-01).
    outcome: text('outcome'),
    durationMs: bigint('duration_ms', { mode: 'number' }),
    exitCode: integer('exit_code'),
    // Where it was born, written with the line (plan 14, D-04) — the conversation as plan 28's
    // `ConversationRef`, never an engine's id in the name of a column.
    workspacePath: text('workspace_path'),
    engine: text('engine'),
    conversationId: text('conversation_id'),
    promptId: text('prompt_id'),
    // On a `recorded` line written since outcomes exist: an outcome is expected (plan 14, D-05).
    tracksOutcome: boolean('tracks_outcome'),
    ...trailColumns,
  },
  (table) => [
    // Keyset pagination is descending over `seq`, scoped by user or by session.
    ...keysetIndexes('audit_entries', table, { name: 'session_id', column: table.sessionId }),
    // The retention purge takes the oldest rows before its cutoff, one batch at a time.
    index('audit_entries_at_idx').on(table.at),
    // The trail filtered by kind walks the owner's entries of that kind, newest first (plan 28, B-33).
    index('audit_entries_user_id_tool_kind_seq_idx').on(
      table.userId,
      table.toolKind,
      desc(table.seq),
    ),
    // A rule's usage and its invocation history walk the entries it answered, newest first — only
    // the entries that name a rule need it (plan 15, D-05). `CREATE INDEX` does not rewrite a row
    // or fire the `UPDATE` trigger, so this is safe to add long after the table has data.
    index('audit_entries_user_id_rule_id_seq_idx')
      .on(table.userId, table.ruleId, desc(table.seq))
      .where(sql`${table.ruleId} IS NOT NULL`),
    // A device's history walks the answers given from it, newest first (plan 17, B-13) — only the
    // entries that name a device need it.
    index('audit_entries_resolved_by_device_id_seq_idx')
      .on(table.resolvedByDeviceId, desc(table.seq))
      .where(sql`${table.resolvedByDeviceId} IS NOT NULL`),
    // The summary and the facets of a period (plan 14, B-12).
    index('audit_entries_user_id_at_idx').on(table.userId, table.at),
    // The folder filter and the sort by folder, both ways (plan 14, D-11).
    index('audit_entries_user_id_workspace_path_seq_idx').on(
      table.userId,
      table.workspacePath,
      table.seq,
    ),
    // The sort by kind, both ways — ascending in `seq`, so a backward scan is the descending sort.
    index('audit_entries_user_id_tool_kind_asc_seq_idx').on(
      table.userId,
      table.toolKind,
      table.seq,
    ),
    // The sort by duration walks the outcome lines alone.
    index('audit_entries_user_id_duration_ms_seq_idx')
      .on(table.userId, table.durationMs, table.seq)
      .where(sql`${table.decision} = 'concluded'`),
    // The search in the input: trigrams over the input as text (plan 14, D-08).
    index('audit_entries_input_trgm_idx').using('gin', sql`(${table.input}::text) gin_trgm_ops`),
    // One record per invocation **per fact**. A redelivered tool call writes `recorded` again and
    // collides with the entry it repeats, so the trail never claims a command ran twice; a
    // permission decision about the same invocation is a different fact and gets its own row.
    // `NULLS DISTINCT` is the default and it is the point: `tool_use_id` is nullable because the
    // engine does not always give one, and under that rule two rows without an id do not collide.
    uniqueIndex('audit_entries_session_id_tool_use_id_decision_key').on(
      table.sessionId,
      table.toolUseId,
      table.decision,
    ),
    check(
      'audit_entries_decision_known',
      sql`${table.decision} IN ('recorded', 'allowed', 'denied', 'concluded')`,
    ),
    check(
      'audit_entries_outcome_known',
      sql`${table.outcome} IS NULL OR ${table.outcome} IN ('succeeded', 'failed', 'interrupted', 'refused')`,
    ),
    // Only the outcome line carries an outcome, and it always does (plan 14, S-20).
    check(
      'audit_entries_outcome_only_concluded',
      sql`(${table.decision} = 'concluded') = (${table.outcome} IS NOT NULL) AND (${table.decision} = 'concluded' OR (${table.durationMs} IS NULL AND ${table.exitCode} IS NULL))`,
    ),
    // The outcome line is a report, not a decision, and it does not repeat the input.
    check(
      'audit_entries_concluded_is_bare',
      sql`${table.decision} <> 'concluded' OR (${table.input} = '{}'::jsonb AND ${table.requestId} IS NULL AND ${table.auto} IS NULL AND ${table.ruleId} IS NULL AND ${table.scope} IS NULL AND ${table.resolvedBy} IS NULL AND ${table.resolvedFrom} IS NULL AND ${table.resolvedByDeviceId} IS NULL)`,
    ),
    check(
      'audit_entries_tracks_outcome_on_recorded',
      sql`${table.tracksOutcome} IS NULL OR ${table.decision} = 'recorded'`,
    ),
    // The hook fires before anybody has voted, so its entry carries no verdict.
    check(
      'audit_entries_recorded_has_no_verdict',
      sql`${table.decision} <> 'recorded' OR (${table.requestId} IS NULL AND ${table.auto} IS NULL AND ${table.ruleId} IS NULL AND ${table.scope} IS NULL AND ${table.resolvedBy} IS NULL AND ${table.resolvedFrom} IS NULL AND ${table.resolvedByDeviceId} IS NULL)`,
    ),
    // A rule is what answers when nobody does.
    check('audit_entries_rule_is_automatic', sql`${table.ruleId} IS NULL OR ${table.auto} IS TRUE`),
  ],
);
