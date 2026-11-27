import { boolean, check, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { auditColumns } from './columns';

/** One custom shell profile as stored — the same three fields the `PUT` accepts, nothing more. */
export interface StoredShellProfile {
  readonly name: string;
  readonly path: string;
  readonly args: readonly string[];
}

/**
 * A user's terminal settings (plan 12, B-14, B-15), written by migration `0031`: the custom shell
 * profiles, the default one, and whether shell integration is injected at spawn. One row per user;
 * a user who never saved has none and reads the defaults. No environment variables per profile
 * (D-13).
 *
 * See docs/architecture/backend/05-persistence.md.
 */
export const terminalSettings = pgTable(
  'terminal_settings',
  {
    userId: text('user_id').primaryKey(),
    customProfiles: jsonb('custom_profiles')
      .$type<readonly StoredShellProfile[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    defaultProfile: text('default_profile'),
    shellIntegration: boolean('shell_integration').notNull().default(true),
    ...auditColumns,
  },
  (table) => [
    check(
      'terminal_settings_custom_profiles_array',
      sql`jsonb_typeof(${table.customProfiles}) = 'array'`,
    ),
  ],
);
