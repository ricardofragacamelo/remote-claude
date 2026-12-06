import { check, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/**
 * The saved views of the trail (plan 14, B-23, D-10): a name and the search of `/audit` it reopens.
 *
 * A preference of the user — mutable and deletable — so it lives apart from the trail, whose
 * append-only triggers it does not share: a view is not a fact.
 */
export const auditSavedViews = pgTable(
  'audit_saved_views',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    filters: jsonb('filters').$type<Record<string, unknown>>().notNull(),
    // The key the client minted for one save: the same key twice is one view (S-103).
    requestKey: text('request_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex('audit_saved_views_user_id_name_key').on(table.userId, table.name),
    uniqueIndex('audit_saved_views_user_id_request_key_key')
      .on(table.userId, table.requestKey)
      .where(sql`${table.requestKey} IS NOT NULL`),
    check('audit_saved_views_name_not_blank', sql`length(btrim(${table.name})) BETWEEN 1 AND 80`),
  ],
);
