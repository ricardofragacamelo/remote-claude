import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate, migrationFiles } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const FIRST = '0032_device_recognition.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
const AT = '2026-11-27T12:00:00.000Z';

/** A device row as the tables before plan 17 wrote it. */
function insertDevice(
  connection: DatabaseConnection,
  id: string,
  status: string,
  instants: { approvedAt?: string; revokedAt?: string } = {},
): Promise<unknown> {
  return connection.pool.query(
    `INSERT INTO "devices" ("id", "user_id", "install_id", "name", "platform", "app_version",
       "push_token", "locale", "status", "registered_at", "last_seen_at", "approved_at", "revoked_at")
     VALUES ($1, 'auth|owner', $1, 'Pixel 8', 'android', '1.0.0', 'token', 'en', $2, $3, $3, $4, $5)`,
    [id, status, AT, instants.approvedAt ?? null, instants.revokedAt ?? null],
  );
}

/**
 * The migrations of plan 17's B-06 and B-10 over a database that already has devices: six nullable
 * columns that leave every row as it was — S-13 — and `device.renamed` in the trail.
 */
describe('migrations 0032 and 0033 — the device recognises itself', () => {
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

    await insertDevice(connection, 'dev_pending', 'pending');
    await insertDevice(connection, 'dev_approved', 'approved', { approvedAt: AT });
    await insertDevice(connection, 'dev_revoked', 'revoked', { approvedAt: AT, revokedAt: AT });

    await migrate(connection.pool, MIGRATIONS);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  // S-13
  it('leaves the new columns null on every row, and no device changes state — S-13', async () => {
    const rows = await connection.pool.query(
      `SELECT "id", "status", "label", "model", "os_version", "notification_permission",
              "last_push_at", "last_push_outcome"
         FROM "devices" ORDER BY "id"`,
    );

    expect(rows.rows).toEqual(
      ['approved', 'pending', 'revoked'].map((status) => ({
        id: `dev_${status}`,
        status,
        label: null,
        model: null,
        os_version: null,
        notification_permission: null,
        last_push_at: null,
        last_push_outcome: null,
      })),
    );
  });

  it('is idempotent: running both files again changes nothing', async () => {
    for (const file of [FIRST, '0033_device_renamed.sql']) {
      await connection.pool.query(readFileSync(path.join(MIGRATIONS, file), 'utf8'));
    }

    const rows = await connection.pool.query(`SELECT "status" FROM "devices" ORDER BY "id"`);
    expect(rows.rows.map((row: { status: string }) => row.status)).toEqual([
      'approved',
      'pending',
      'revoked',
    ]);
  });

  it.each([
    ['a label of 61 characters', `"label" = repeat('a', 61)`, 'devices_label_bounded'],
    ['an empty label', `"label" = ''`, 'devices_label_bounded'],
    ['a model of 101 characters', `"model" = repeat('m', 101)`, 'devices_model_bounded'],
    ['a system version of 51', `"os_version" = repeat('v', 51)`, 'devices_os_version_bounded'],
    [
      'a permission outside the four words',
      `"notification_permission" = 'blocked'`,
      'devices_notification_permission_known',
    ],
    [
      'an outcome outside the four words',
      `"last_push_outcome" = 'bounced', "last_push_at" = now()`,
      'devices_last_push_outcome_known',
    ],
    ['an outcome with no instant', `"last_push_outcome" = 'delivered'`, 'devices_last_push_whole'],
  ])('refuses %s', async (_, assignment, constraint) => {
    await expect(
      connection.pool.query(`UPDATE "devices" SET ${assignment} WHERE "id" = 'dev_pending'`),
    ).rejects.toMatchObject({ constraint });
  });

  it('accepts what the contract allows', async () => {
    await connection.pool.query(
      `UPDATE "devices" SET "label" = repeat('a', 60), "model" = repeat('m', 100),
         "os_version" = repeat('v', 50), "notification_permission" = 'notAsked',
         "last_push_at" = now(), "last_push_outcome" = 'tokenRejected'
       WHERE "id" = 'dev_approved'`,
    );
  });

  it('takes device.renamed in the trail, and still refuses a kind nobody declared', async () => {
    await connection.pool.query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ('01JDEVICERENAMED0000000001', 'auth|owner', 'device.renamed', 'dev_1', 'Work', $1)`,
      [AT],
    );

    await expect(
      connection.pool.query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ('01JDEVICERENAMED0000000002', 'auth|owner', 'device.relabelled', 'd', 'W', $1)`,
        [AT],
      ),
    ).rejects.toMatchObject({ constraint: 'audit_events_kind_known' });
  });
});
