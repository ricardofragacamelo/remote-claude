import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate, migrationFiles } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0031_terminal.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
const AT = '2026-11-26T12:00:00.000Z';

/**
 * The migration of the integrated terminal (plan 12, B-12, B-14): the three trail kinds join the
 * CHECK without touching a row already there, a kind nobody declared is still refused, and the
 * settings table is born empty — S-107.
 */
describe('migration 0031 — the terminal', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    const before = mkdtempSync(path.join(tmpdir(), 'rc-migrations-'));
    for (const file of (await migrationFiles(MIGRATIONS)).filter((name) => name < MIGRATION)) {
      copyFileSync(path.join(MIGRATIONS, file), path.join(before, file));
    }
    await migrate(connection.pool, before);

    await connection.pool.query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ('01JTERMINALMIGRATION000001', 'auth|owner', 'device.approved', 'd1', 'Pixel', $1)`,
      [AT],
    );

    await migrate(connection.pool, MIGRATIONS);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('keeps the rows written before it — S-107', async () => {
    const rows = await connection.pool.query('SELECT "id", "kind" FROM "audit_events"');

    expect(rows.rows).toEqual([{ id: '01JTERMINALMIGRATION000001', kind: 'device.approved' }]);
  });

  it.each([
    ['terminal.opened', '01JTERMINAL0PENED000000000'],
    ['terminal.attached', '01JTERMINALATTACHED0000000'],
    ['terminal.closed', '01JTERMINALC10SED000000000'],
  ])('accepts %s in the trail — S-107', async (kind, id) => {
    await connection.pool.query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ($1, 'auth|owner', $2, 't1', '/srv/app', $3)`,
      [id, kind, AT],
    );
  });

  it('still refuses a kind no migration declared — S-107', async () => {
    await expect(
      connection.pool.query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ('01JTERMINALUNKNOWNKIND0000', 'auth|owner', 'terminal.keystroke', 't1', '/srv/app', $1)`,
        [AT],
      ),
    ).rejects.toMatchObject({ constraint: 'audit_events_kind_known' });
  });

  it('creates terminal_settings, refusing custom profiles that are not a list', async () => {
    await connection.pool.query(
      `INSERT INTO "terminal_settings" ("user_id") VALUES ('auth|owner')`,
    );
    const row = await connection.pool.query('SELECT * FROM "terminal_settings"');

    expect(row.rows[0]).toMatchObject({
      user_id: 'auth|owner',
      custom_profiles: [],
      default_profile: null,
      shell_integration: true,
    });
    await expect(
      connection.pool.query(
        `INSERT INTO "terminal_settings" ("user_id", "custom_profiles") VALUES ('auth|x', '{}'::jsonb)`,
      ),
    ).rejects.toMatchObject({ constraint: 'terminal_settings_custom_profiles_array' });
  });

  it('changes nothing when it runs again — idempotência', async () => {
    const before = await connection.pool.query('SELECT count(*) FROM "audit_events"');

    await connection.pool.query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    const after = await connection.pool.query('SELECT count(*) FROM "audit_events"');
    expect(after.rows).toEqual(before.rows);
  });
});
