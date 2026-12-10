import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * The `decisions` table: what waits for a person to decide, opened by whoever needs the answer
 * (plan 31, B-05).
 *
 * The pending permission requests are not here — they are projected from the registry in memory
 * (D-02). The id is a ULID minted by the domain; `(user_id, idempotency_key)` is unique, which is what
 * makes opening idempotent. The shape of `questions`, `evidence`, `source_ref` and `answer` is the
 * contract's. Every change is written behind `status = 'open'`: that is what makes "the first answer
 * wins" true between processes. `created_at` is the application's clock, never a default.
 */
export const decisions = pgTable(
  'decisions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    source: text('source').notNull(),
    sourceRef: jsonb('source_ref').$type<Record<string, unknown>>(),
    title: text('title').notNull(),
    /** The key of the title of a decision the backend opened (plan 34, D-41, migration 0050). */
    titleKey: text('title_key'),
    titleParams: jsonb('title_params').$type<Record<string, string>>(),
    context: text('context'),
    questions: jsonb('questions').$type<unknown[]>().notNull(),
    evidence: jsonb('evidence').$type<unknown[]>().notNull(),
    blocks: text('blocks'),
    deadline: timestamp('deadline', { withTimezone: true }),
    onDeadline: text('on_deadline'),
    status: text('status').notNull(),
    answer: jsonb('answer').$type<unknown[]>().notNull(),
    answeredBy: text('answered_by'),
    answeredFrom: text('answered_from'),
    answeredByDeviceId: text('answered_by_device_id'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    closedReason: text('closed_reason'),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    seenAt: timestamp('seen_at', { withTimezone: true }),
    remindersSent: integer('reminders_sent').notNull().default(0),
    /** `imported` for one that came with an imported run — never in the box (plan 33, D-14). */
    origin: text('origin').notNull().default('native'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('decisions_user_id_idempotency_key_key').on(table.userId, table.idempotencyKey),
    index('decisions_user_id_status_idx').on(table.userId, table.status),
    index('decisions_deadline_open_idx')
      .on(table.deadline)
      .where(sql`${table.status} = 'open' AND ${table.deadline} IS NOT NULL`),
    index('decisions_remindable_idx')
      .on(table.createdAt)
      .where(
        sql`${table.status} = 'open' AND ${table.blocks} IS NOT NULL AND ${table.seenAt} IS NULL`,
      ),
    index('decisions_closed_at_idx')
      .on(table.closedAt)
      .where(sql`${table.closedAt} IS NOT NULL`),
    index('decisions_user_id_recent_idx')
      .on(table.userId, table.closedAt.desc(), table.id.desc())
      .where(sql`${table.closedAt} IS NOT NULL`),
    check(
      'decisions_status_known',
      sql`${table.status} IN ('open', 'answered', 'superseded', 'cancelled', 'expired')`,
    ),
    check(
      'decisions_blocks_known',
      sql`${table.blocks} IS NULL OR ${table.blocks} IN ('run', 'item')`,
    ),
    check(
      'decisions_on_deadline_known',
      sql`${table.onDeadline} IS NULL OR ${table.onDeadline} IN ('recommended', 'stop')`,
    ),
    check(
      'decisions_answered_by_known',
      sql`${table.answeredBy} IS NULL OR ${table.answeredBy} IN ('user', 'deadline')`,
    ),
    check(
      'decisions_answered_from_known',
      sql`${table.answeredFrom} IS NULL OR ${table.answeredFrom} IN ('web', 'mobile')`,
    ),
    check(
      'decisions_closed_has_instant',
      sql`(${table.status} = 'open') = (${table.closedAt} IS NULL)`,
    ),
    check('decisions_reminders_sent_range', sql`${table.remindersSent} >= 0`),
    check('decisions_origin_known', sql`${table.origin} IN ('native', 'imported')`),
  ],
);
