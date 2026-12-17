import { check, pgTable, text } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { auditColumns } from './columns';

/**
 * What the screen changed in the configuration of the installation (ADR-033), written by migration
 * `0056`: one row per variable, which wins over the environment while it exists. Restoring the default
 * deletes the row. `revision` changes on every write — what an `If-Match` names.
 *
 * See docs/architecture/shared/14-installation-settings.md.
 */
export const installationSettings = pgTable(
  'installation_settings',
  {
    key: text('key').primaryKey(),
    value: text('value').notNull(),
    revision: text('revision').notNull(),
    updatedBy: text('updated_by').notNull(),
    ...auditColumns,
  },
  (table) => [
    check('installation_settings_key_shape', sql`${table.key} ~ '^[A-Z][A-Z0-9_]*$'`),
    check('installation_settings_value_length', sql`char_length(${table.value}) <= 4096`),
  ],
);
