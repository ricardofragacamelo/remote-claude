import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate, migrationFiles } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const FIRST = '0034_device_push_tested.sql';
const LAST = '0035_device_answers.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
const AT = '2026-11-27T12:00:00.000Z';

/** A decision entry, as the trail before plan 17's B-13 wrote it — or after, naming a device. */
function insertDecision(
  connection: DatabaseConnection,
  id: string,
  extra: { column?: string; value?: string | null; decision?: string } = {},
): Promise<unknown> {
  const decision = extra.decision ?? 'allowed';
  const verdict =
    decision === 'recorded'
      ? `NULL, NULL, NULL, NULL, NULL`
      : `'req-${id}', false, 'once', 'auth|owner', 'mobile'`;
  const columns = extra.column === undefined ? '' : `, "${extra.column}"`;
  const values = extra.column === undefined ? '' : `, $2`;

  return connection.pool.query(
    `INSERT INTO "audit_entries" ("id", "user_id", "session_id", "tool_use_id", "tool_name", "input",
       "decision", "request_id", "auto", "scope", "resolved_by", "resolved_from", "at"${columns})
     VALUES ($1, 'auth|owner', '01J0ABCDEFGHJKMNPQRSTVWXYZ', $1, 'Bash', '{}', '${decision}',
       ${verdict}, '${AT}'${values})`,
    extra.column === undefined ? [id] : [id, extra.value ?? null],
  );
}

/**
 * The migrations of plan 17's B-12 and B-13 over a trail that already has entries: the test
 * notification as a fact, and the device an answer came from — a column added to an append-only
 * table without rewriting a row (S-63, S-67).
 */
describe('migrations 0034 and 0035 — the test notification and the answering device', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    const before = mkdtempSync(path.join(tmpdir(), 'rc-migrations-'));
    for (const file of (await migrationFiles(MIGRATIONS)).filter((name) => name < FIRST)) {
      copyFileSync(path.join(MIGRATIONS, file), path.join(before, file));
    }
    await migrate(connection.pool, before);

    await insertDecision(connection, 'ent_before');

    await migrate(connection.pool, MIGRATIONS);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  // S-63
  it('attributes an entry written before the column to no device — S-63', async () => {
    const rows = await connection.pool.query(
      `SELECT "resolved_by_device_id" FROM "audit_entries" WHERE "id" = 'ent_before'`,
    );

    expect(rows.rows).toEqual([{ resolved_by_device_id: null }]);
  });

  // S-67
  it('still refuses UPDATE on the trail, the new column included — S-67', async () => {
    await expect(
      connection.pool.query(
        `UPDATE "audit_entries" SET "resolved_by_device_id" = 'dev_1' WHERE "id" = 'ent_before'`,
      ),
    ).rejects.toThrow();

    const rows = await connection.pool.query(
      `SELECT "resolved_by_device_id" FROM "audit_entries" WHERE "id" = 'ent_before'`,
    );
    expect(rows.rows[0]?.resolved_by_device_id).toBeNull();
  });

  // S-60
  it('takes a device on a decision, and refuses one on a recorded entry — S-60', async () => {
    await insertDecision(connection, 'ent_phone', {
      column: 'resolved_by_device_id',
      value: 'dev_1',
    });

    await expect(
      insertDecision(connection, 'ent_hook', {
        decision: 'recorded',
        column: 'resolved_by_device_id',
        value: 'dev_1',
      }),
    ).rejects.toMatchObject({ constraint: 'audit_entries_recorded_has_no_verdict' });
  });

  it('indexes the answers of a device, newest first, only where there is one', async () => {
    const rows = await connection.pool.query(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'audit_entries_resolved_by_device_id_seq_idx'`,
    );

    expect(String(rows.rows[0]?.indexdef)).toMatch(
      /\(resolved_by_device_id, seq DESC\) WHERE \(resolved_by_device_id IS NOT NULL\)/,
    );
  });

  it('takes device.pushTested in the trail, and still refuses a kind nobody declared', async () => {
    await connection.pool.query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "details", "at")
       VALUES ('01JDEVICEPUSHTESTED0000001', 'auth|owner', 'device.pushTested', 'dev_1', 'Pixel',
         '{"outcome":"delivered"}', $1)`,
      [AT],
    );

    await expect(
      connection.pool.query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ('01JDEVICEPUSHTESTED0000002', 'auth|owner', 'device.pinged', 'd', 'P', $1)`,
        [AT],
      ),
    ).rejects.toMatchObject({ constraint: 'audit_events_kind_known' });
  });

  it('is idempotent: running both files again changes nothing', async () => {
    for (const file of [FIRST, LAST]) {
      await connection.pool.query(readFileSync(path.join(MIGRATIONS, file), 'utf8'));
    }

    const rows = await connection.pool.query(
      `SELECT count(*)::int AS "entries" FROM "audit_entries"`,
    );
    expect(rows.rows[0]?.entries).toBe(2);
  });
});
