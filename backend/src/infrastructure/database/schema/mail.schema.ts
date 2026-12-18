import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const instant = (name: string) => timestamp(name, { withTimezone: true });

/**
 * Each user's verified address (plan 37, B-04, migration `0057`): the one of the most recent token —
 * the destination of the user's own mail, and nothing more. See the migration for why each column.
 */
export const userMailAddresses = pgTable(
  'user_mail_addresses',
  {
    userId: text('user_id').primaryKey(),
    address: text('address').notNull(),
    verifiedBy: text('verified_by').notNull().default('identity-provider'),
    firstSeenAt: instant('first_seen_at').notNull(),
    lastSeenAt: instant('last_seen_at').notNull(),
    lastTestAt: instant('last_test_at'),
  },
  (table) => [
    check(
      'user_mail_addresses_address_length',
      sql`char_length(${table.address}) BETWEEN 3 AND 320`,
    ),
    check(
      'user_mail_addresses_verified_by_known',
      sql`${table.verifiedBy} IN ('identity-provider')`,
    ),
  ],
);
