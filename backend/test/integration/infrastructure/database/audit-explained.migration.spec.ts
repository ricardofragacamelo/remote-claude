import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate, migrationFiles } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0038_audit_explained.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
/** Inside the floor: the trigger refuses to delete it. */
const RECENT = new Date().toISOString();
/** Long past the 2160 hours of the floor: the purge may take it. */
const OLD = new Date(Date.now() - 200 * 24 * 3_600_000).toISOString();

const insertLine = `INSERT INTO "audit_entries"
  ("id", "user_id", "session_id", "tool_use_id", "tool_name", "tool_kind", "input", "decision", "at"`;

/**
 * The migration of the trail explained (plan 14, B-07): the outcome line, the link and the marker,
 * proved in the database and not on paper — S-14, S-15, S-16, S-20.
 */
describe('migration 0038 — the outcome, the link and the search', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let before: { id: string; seq: string; input: unknown }[] = [];

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    const earlier = mkdtempSync(path.join(tmpdir(), 'rc-migrations-'));
    for (const file of (await migrationFiles(MIGRATIONS)).filter((name) => name < MIGRATION)) {
      copyFileSync(path.join(MIGRATIONS, file), path.join(earlier, file));
    }
    await migrate(connection.pool, earlier);

    // Lines of before: a recorded one, a decision and a line without a tool use id.
    await query(
      `${insertLine}) VALUES
      ('01JF0000000000000000000A01', 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ', 'tu-1', 'Bash', 'shell', '{"command":"ls"}', 'recorded', $1),
      ('01JF0000000000000000000A02', 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ', 'tu-1', 'Bash', 'shell', '{"command":"ls"}', 'allowed', $1),
      ('01JF0000000000000000000A03', 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ', NULL, 'Read', 'file.read', '{"file_path":"/a"}', 'recorded', $1)`,
      [OLD],
    );
    before = (
      await query(`SELECT "id", "seq"::text AS "seq", "input" FROM "audit_entries" ORDER BY "seq"`)
    ).rows as typeof before;

    await query(`CREATE TABLE "_update_probe" ("fired" int NOT NULL DEFAULT 0)`);
    await query(`INSERT INTO "_update_probe" VALUES (0)`);
    await query(`CREATE FUNCTION "_count_update"() RETURNS trigger AS $$
      BEGIN UPDATE "_update_probe" SET "fired" = "fired" + 1; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await query(`CREATE TRIGGER "_count_update_trigger" BEFORE UPDATE ON "audit_entries"
      FOR EACH ROW EXECUTE FUNCTION "_count_update"()`);

    await migrate(connection.pool, MIGRATIONS);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('rewrites no line: count, seq and content as before, and no UPDATE fired — S-16', async () => {
    const after = await query(
      `SELECT "id", "seq"::text AS "seq", "input" FROM "audit_entries" WHERE "id" LIKE '01JF0000000000000000000A%' ORDER BY "seq"`,
    );
    const fired = await query(`SELECT "fired" FROM "_update_probe"`);

    expect(after.rows).toEqual(before);
    expect(fired.rows[0]).toEqual({ fired: 0 });
  });

  it('leaves every new column null on the lines of before', async () => {
    const row = await query(
      `SELECT "outcome", "duration_ms", "exit_code", "workspace_path", "engine", "conversation_id",
              "prompt_id", "tracks_outcome"
         FROM "audit_entries" WHERE "id" = '01JF0000000000000000000A01'`,
    );

    expect(Object.values(row.rows[0] as object).every((value) => value === null)).toBe(true);
  });

  it('takes an outcome line, with its link', async () => {
    await query(
      `${insertLine}, "outcome", "duration_ms", "exit_code", "workspace_path", "engine", "conversation_id", "prompt_id")
       VALUES ('01JF0000000000000000000B01', 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ', 'tu-1', 'Bash', 'shell', '{}',
               'concluded', $1, 'failed', 12, 3, '/srv/app', 'claude', 'c-1', 'p-1')`,
      [RECENT],
    );
  });

  it('refuses an UPDATE of an outcome line — S-14', async () => {
    await expect(
      query(
        `UPDATE "audit_entries" SET "outcome" = 'succeeded' WHERE "id" = '01JF0000000000000000000B01'`,
      ),
    ).rejects.toMatchObject({ code: '23001' });
  });

  it('refuses a DELETE inside the floor, and lets the purge take what is past it — S-15', async () => {
    await expect(
      query(`DELETE FROM "audit_entries" WHERE "id" = '01JF0000000000000000000B01'`),
    ).rejects.toMatchObject({ code: '23001' });

    await query(
      `${insertLine}, "outcome") VALUES ('01JF0000000000000000000B02', 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ',
        'tu-9', 'Bash', 'shell', '{}', 'concluded', $1, 'succeeded')`,
      [OLD],
    );
    const deleted = await query(
      `DELETE FROM "audit_entries" WHERE "id" = '01JF0000000000000000000B02'`,
    );
    expect(deleted.rowCount).toBe(1);
  });

  it.each([
    [
      'an outcome on a line that is not concluded',
      `'01JF0000000000000000000C01', 'tu-c1', '{"command":"ls"}', 'recorded', 'succeeded', NULL, NULL`,
      'audit_entries_outcome_only_concluded',
    ],
    [
      'a concluded line without an outcome',
      `'01JF0000000000000000000C02', 'tu-c2', '{}', 'concluded', NULL, NULL, NULL`,
      'audit_entries_outcome_only_concluded',
    ],
    [
      'a duration on a decision',
      `'01JF0000000000000000000C03', 'tu-c3', '{"command":"ls"}', 'allowed', NULL, 5, NULL`,
      'audit_entries_outcome_only_concluded',
    ],
    [
      'a concluded line that repeats the input',
      `'01JF0000000000000000000C04', 'tu-c4', '{"command":"ls"}', 'concluded', 'failed', NULL, NULL`,
      'audit_entries_concluded_is_bare',
    ],
    [
      'an outcome outside the vocabulary',
      `'01JF0000000000000000000C05', 'tu-c5', '{}', 'concluded', 'exploded', NULL, NULL`,
      'audit_entries_outcome_known',
    ],
  ])('refuses %s — S-20', async (_name, values, constraint) => {
    await expect(
      query(
        `${insertLine.replace('"tool_use_id", "tool_name", "tool_kind", "input", "decision", "at"', '"tool_use_id", "input", "decision", "outcome", "duration_ms", "exit_code", "tool_name", "tool_kind", "at"')})
         VALUES (${values.replace(/^('[^']+'), /, `$1, 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ', `)}, 'Bash', 'shell', $1)`,
        [RECENT],
      ),
    ).rejects.toMatchObject({ code: '23514', constraint });
  });

  it('refuses a verdict on a concluded line — S-20', async () => {
    await expect(
      query(
        `${insertLine}, "outcome", "request_id", "auto", "scope") VALUES ('01JF0000000000000000000C06', 'auth|owner',
          '01J0ABCDEFGHJKMNPQRSTVWXYZ', 'tu-c6', 'Bash', 'shell', '{}', 'concluded', $1, 'failed', 'r', false, 'once')`,
        [RECENT],
      ),
    ).rejects.toMatchObject({ code: '23514', constraint: 'audit_entries_concluded_is_bare' });
  });

  it('marks only a recorded line as owing an outcome', async () => {
    await expect(
      query(
        `${insertLine}, "tracks_outcome") VALUES ('01JF0000000000000000000C07', 'auth|owner',
          '01J0ABCDEFGHJKMNPQRSTVWXYZ', 'tu-c7', 'Bash', 'shell', '{"command":"ls"}', 'allowed', $1, true)`,
        [RECENT],
      ),
    ).rejects.toMatchObject({ constraint: 'audit_entries_tracks_outcome_on_recorded' });
  });

  it('accepts an export as a fact of the trail', async () => {
    await query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ('01JF0000000000000000000D01', 'auth|owner', 'audit.exported', 'export', 'csv', $1)`,
      [RECENT],
    );
  });

  it('has the indexes the reading needs, the search among them', async () => {
    const indexes = await query(
      `SELECT "indexname" FROM pg_indexes WHERE "tablename" = 'audit_entries'`,
    );
    const names = indexes.rows.map((row: { indexname: string }) => row.indexname);

    expect(names).toEqual(
      expect.arrayContaining([
        'audit_entries_user_id_at_idx',
        'audit_entries_user_id_workspace_path_seq_idx',
        'audit_entries_user_id_tool_kind_asc_seq_idx',
        'audit_entries_user_id_duration_ms_seq_idx',
        'audit_entries_input_trgm_idx',
      ]),
    );
  });

  it('is idempotent: run again, it changes nothing', async () => {
    await query(`DELETE FROM "_migrations" WHERE "name" = $1`, [MIGRATION]);

    await expect(migrate(connection.pool, MIGRATIONS)).resolves.toEqual([MIGRATION]);
  });
});
