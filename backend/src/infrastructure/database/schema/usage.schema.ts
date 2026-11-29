import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { auditColumns } from './columns';

/**
 * The tables of the `usage` module (plan 16, B-04): numbers, never text. Written by migration
 * `0037`; every query is scoped by `user_id`, the caller's own (R-05).
 *
 * Money is `numeric(20,9)` — nano-dollars, exactly — read and written as a decimal string, never a
 * float (D-03). See docs/architecture/backend/05-persistence.md.
 */

/** One turn of a session opened here — what it cost and how far that cost is to be trusted. */
export const usageTurns = pgTable(
  'usage_turns',
  {
    turnId: text('turn_id').primaryKey(),
    userId: text('user_id').notNull(),
    sessionId: text('session_id').notNull(),
    engine: text('engine').notNull(),
    conversationId: text('conversation_id').notNull(),
    workspacePath: text('workspace_path').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
    durationMs: integer('duration_ms').notNull(),
    durationApiMs: integer('duration_api_ms'),
    numTurns: integer('num_turns'),
    outcome: text('outcome').notNull(),
    costUsd: numeric('cost_usd', { precision: 20, scale: 9 }),
    costBasis: text('cost_basis').notNull(),
    /** Opaque to the core: what the engine's adapter continues a resumed conversation from (D-02). */
    engineBaseline: jsonb('engine_baseline').$type<Record<string, unknown>>(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('usage_turns_user_completed_idx').on(table.userId, table.completedAt),
    index('usage_turns_user_workspace_completed_idx').on(
      table.userId,
      table.workspacePath,
      table.completedAt,
    ),
    index('usage_turns_session_idx').on(table.sessionId),
    index('usage_turns_conversation_completed_idx').on(
      table.engine,
      table.conversationId,
      table.completedAt,
    ),
    check(
      'usage_turns_outcome_known',
      sql`${table.outcome} IN ('completed', 'failed', 'limitReached', 'budgetExceeded', 'cancelled')`,
    ),
    check(
      'usage_turns_cost_basis_known',
      sql`${table.costBasis} IN ('exact', 'reset', 'zeroed', 'baselineUnknown')`,
    ),
    check('usage_turns_cost_not_negative', sql`${table.costUsd} IS NULL OR ${table.costUsd} >= 0`),
    check('usage_turns_duration_not_negative', sql`${table.durationMs} >= 0`),
  ],
);

/** The same turn, by model — each category nullable: one the engine does not report is null. */
export const usageTurnModels = pgTable(
  'usage_turn_models',
  {
    // `REFERENCES usage_turns ON DELETE CASCADE` lives in the migration, which is the schema of
    // record: Drizzle never generates one here, so the reference would be a callback nobody calls.
    turnId: text('turn_id').notNull(),
    model: text('model').notNull(),
    canonicalModel: text('canonical_model'),
    inputTokens: bigint('tokens_input', { mode: 'number' }),
    outputTokens: bigint('tokens_output', { mode: 'number' }),
    cacheReadTokens: bigint('tokens_cache_read', { mode: 'number' }),
    cacheWriteTokens: bigint('tokens_cache_write', { mode: 'number' }),
    reasoningTokens: bigint('tokens_reasoning', { mode: 'number' }),
    webSearches: bigint('web_searches', { mode: 'number' }),
    costUsd: numeric('cost_usd', { precision: 20, scale: 9 }),
    priceBasis: text('price_basis'),
  },
  (table) => [
    primaryKey({ name: 'usage_turn_models_pkey', columns: [table.turnId, table.model] }),
    check(
      'usage_turn_models_price_basis_known',
      sql`${table.priceBasis} IS NULL OR ${table.priceBasis} IN ('list', 'managed', 'unknown')`,
    ),
  ],
);

/** How one user reads their usage: the time zone of the periods, and an optional manual rate. */
export const usageSettings = pgTable('usage_settings', {
  userId: text('user_id').primaryKey(),
  timeZone: text('time_zone').notNull(),
  rateCurrency: text('rate_currency'),
  rateValue: numeric('rate_value', { precision: 20, scale: 6 }),
  rateInformedOn: date('rate_informed_on', { mode: 'string' }),
  ...auditColumns,
});

/** A budget of a user, or of a folder of theirs — soft-deleted, so a deletion can be undone. */
export const usageBudgets = pgTable(
  'usage_budgets',
  {
    id: text('id').primaryKey(),
    scope: text('scope').notNull(),
    folder: text('folder'),
    userId: text('user_id').notNull(),
    period: text('period').notNull(),
    unit: text('unit').notNull(),
    limitValue: numeric('limit_value', { precision: 20, scale: 9 }).notNull(),
    thresholds: smallint('thresholds').array().notNull(),
    mode: text('mode').notNull(),
    push: boolean('push').notNull(),
    ...auditColumns,
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('usage_budgets_live_scope_key')
      .on(table.userId, table.scope, sql`coalesce(${table.folder}, '')`, table.period)
      .where(sql`${table.deletedAt} IS NULL`),
    check('usage_budgets_scope_known', sql`${table.scope} IN ('user', 'folder')`),
    check(
      'usage_budgets_folder_of_scope',
      sql`(${table.scope} = 'folder') = (${table.folder} IS NOT NULL)`,
    ),
    check('usage_budgets_period_known', sql`${table.period} IN ('day', 'month')`),
    check('usage_budgets_unit_known', sql`${table.unit} IN ('usd', 'tokens')`),
    check('usage_budgets_mode_known', sql`${table.mode} IN ('notify', 'block')`),
    check('usage_budgets_limit_positive', sql`${table.limitValue} > 0`),
  ],
);

/** One threshold of one budget crossed in one period — once, whoever crossed it (S-99). */
export const usageBudgetAlerts = pgTable(
  'usage_budget_alerts',
  {
    id: text('id').primaryKey(),
    // `REFERENCES usage_budgets ON DELETE CASCADE`, in the migration — as for the models of a turn.
    budgetId: text('budget_id').notNull(),
    userId: text('user_id').notNull(),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    threshold: smallint('threshold').notNull(),
    spent: numeric('spent', { precision: 20, scale: 9 }).notNull(),
    limitValue: numeric('limit_value', { precision: 20, scale: 9 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    seenAt: timestamp('seen_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('usage_budget_alerts_once_key').on(
      table.budgetId,
      table.periodStart,
      table.threshold,
    ),
    index('usage_budget_alerts_user_created_idx').on(table.userId, table.createdAt),
    check('usage_budget_alerts_threshold_range', sql`${table.threshold} BETWEEN 1 AND 100`),
  ],
);
