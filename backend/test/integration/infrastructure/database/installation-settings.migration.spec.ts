import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0056_installation_settings.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

const KINDS = ['installationSetting.changed', 'installationSetting.reset'];

/** The configuration of the installation on the screen (ADR-033). */
describe('migration 0056 — the values the screen stored, and their facts in the trail', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const constraint = async (name: string): Promise<string> => {
    const found = await query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1`,
      [name],
    );
    return String(found.rows[0]?.def);
  };
  const setting = (key: string, value: string) =>
    query(
      `INSERT INTO "installation_settings" ("key", "value", "revision", "updated_by")
       VALUES ($1, $2, 'r-1', 'auth|operator')`,
      [key, value],
    );
  const event = (id: string, kind: string) =>
    query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ($1, 'auth|operator', $2, 'installation', 'LOG_LEVEL', now())`,
      [id, kind],
    );

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('creates the table with its columns, the timestamps defaulted — S-10', async () => {
    const columns = await query(
      `SELECT column_name, is_nullable FROM information_schema.columns
       WHERE table_name = 'installation_settings' ORDER BY ordinal_position`,
    );
    expect(columns.rows).toEqual([
      { column_name: 'key', is_nullable: 'NO' },
      { column_name: 'value', is_nullable: 'NO' },
      { column_name: 'revision', is_nullable: 'NO' },
      { column_name: 'updated_by', is_nullable: 'NO' },
      { column_name: 'created_at', is_nullable: 'NO' },
      { column_name: 'updated_at', is_nullable: 'NO' },
    ]);

    await setting('RC_WORKFLOW_MAX_TIMEOUT', '');
    const row = await query(
      `SELECT "value", "created_at" IS NOT NULL AS created, "updated_at" IS NOT NULL AS updated
       FROM "installation_settings" WHERE "key" = 'RC_WORKFLOW_MAX_TIMEOUT'`,
    );
    expect(row.rows[0]).toEqual({ value: '', created: true, updated: true });
  });

  it('keeps one row per variable — S-57', async () => {
    await setting('RC_SESSION_MAX_TURNS', '10');

    await expect(setting('RC_SESSION_MAX_TURNS', '20')).rejects.toThrow(
      /installation_settings_pkey/,
    );
  });

  it.each(['log_level', '1RC', 'RC-LEVEL', ''])(
    'refuses a key that is not a variable name (%j) — S-14',
    async (key) => {
      await expect(setting(key, 'x')).rejects.toThrow(/installation_settings_key_shape/);
    },
  );

  it('takes a value of 4096 characters and refuses one of 4097 — S-41', async () => {
    await expect(setting('RC_AT_THE_LIMIT', 'x'.repeat(4096))).resolves.toBeDefined();

    await expect(setting('RC_ABOVE_THE_LIMIT', 'x'.repeat(4097))).rejects.toThrow(
      /installation_settings_value_length/,
    );
  });

  it('takes the two facts of the screen in the trail, and still refuses an unknown kind — S-43', async () => {
    const kinds = await constraint('audit_events_kind_known');
    for (const kind of KINDS) {
      expect(kinds).toContain(`'${kind}'`);
    }
    expect(kinds).toContain("'workflow.builderClosed'");

    await expect(
      event('01JIS0EVENT00000000000001', 'installationSetting.changed'),
    ).resolves.toBeDefined();
    await expect(
      event('01JIS0EVENT00000000000002', 'installationSetting.reset'),
    ).resolves.toBeDefined();
    await expect(event('01JIS0EVENT00000000000003', 'installationSetting.deleted')).rejects.toThrow(
      /audit_events_kind_known/,
    );
  });

  it('changes nothing when it runs again — idempotência', async () => {
    const before = await query(`SELECT count(*)::int AS n FROM "installation_settings"`);

    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    const after = await query(`SELECT count(*)::int AS n FROM "installation_settings"`);
    expect(after.rows[0]?.n).toBe(before.rows[0]?.n);
    expect(await constraint('audit_events_kind_known')).toContain("'installationSetting.reset'");
    const facts = await query(
      `SELECT count(*)::int AS n FROM "audit_events" WHERE "kind" LIKE 'installationSetting.%'`,
    );
    expect(facts.rows[0]?.n).toBe(2);
  });
});
