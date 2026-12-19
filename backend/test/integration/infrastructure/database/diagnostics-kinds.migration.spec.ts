import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUDIT_EVENT_KINDS } from '@domain/audit';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate, migrationFiles } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0036_diagnostics_kinds.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
const AT = '2026-11-28T12:00:00.000Z';

/** The kinds a later migration added — `0037_usage` (plan 16); its own spec checks them. */
const LATER_KINDS = new Set<string>([
  'usage.budgetCreated',
  'usage.budgetUpdated',
  'usage.budgetDeleted',
  'audit.exported',
  'decision.answered',
  'workflow.activated',
  'workflow.deactivated',
  'workflow.triggered',
  'workflow.controlled',
  'workflow.exported',
  'workflow.imported',
  'workflow.importRefused',
  'workflow.remediated',
  'workflow.run.exported',
  'workflow.run.imported',
  'workflow.verified',
  'workflow.committed',
  'permission.workflowClaimed',
  'permission.workflowAnswered',
  'permission.handedOver',
  'workflow.builderOpened',
  'workflow.builderProposed',
  'workflow.builderClosed',
  'installationSetting.changed',
  'installationSetting.reset',
  'mail.testSent',
  'workflow.delivered',
  'workflow.scheduleMissed',
]);

/** A fact of the trail, as `audit_events` takes one. */
function insertEvent(connection: DatabaseConnection, id: string, kind: string): Promise<unknown> {
  return connection.pool.query(
    `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "details", "at")
     VALUES ($1, 'auth|operator', $2, 'backend', 'backend', '{"from":"info","to":"debug"}', $3)`,
    [id, kind, AT],
  );
}

/**
 * The migration of plan 18's B-06 over a trail that already has facts: the two kinds of the logs
 * and diagnostics, refused before it and taken after it (S-03), with the probe's kind already there.
 */
describe('migration 0036 — the kinds of the logs and diagnostics', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let before: string;
  let upTo: string;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    before = mkdtempSync(path.join(tmpdir(), 'rc-migrations-'));
    upTo = mkdtempSync(path.join(tmpdir(), 'rc-migrations-'));
    for (const file of (await migrationFiles(MIGRATIONS)).filter((name) => name <= MIGRATION)) {
      copyFileSync(path.join(MIGRATIONS, file), path.join(upTo, file));
      if (file < MIGRATION) {
        copyFileSync(path.join(MIGRATIONS, file), path.join(before, file));
      }
    }
    await migrate(connection.pool, before);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  // S-03 — the order matters: refused first, on the schema before 0036; taken after it.
  it('refuses a diagnostics.* kind before the migration — S-03', async () => {
    for (const [index, kind] of [
      'diagnostics.logLevelChanged',
      'diagnostics.logsExported',
    ].entries()) {
      await expect(
        insertEvent(connection, `01JDIAGBEFORE00000000000${String(index)}`, kind),
      ).rejects.toMatchObject({
        constraint: 'audit_events_kind_known',
      });
    }
  });

  it('already takes the probe of an engine’s extension, from plan 28', async () => {
    await insertEvent(connection, '01JDIAGPROBE0000000000000A', 'engine.diagnosticsProbed');

    const rows = await connection.pool.query(
      `SELECT "kind" FROM "audit_events" WHERE "id" = '01JDIAGPROBE0000000000000A'`,
    );
    expect(rows.rows).toEqual([{ kind: 'engine.diagnosticsProbed' }]);
  });

  it('takes both after it, and still refuses a kind nobody declared — S-03', async () => {
    // Up to this migration and no further: a later one widens the CHECK again, and is checked by
    // its own spec — which also proves the CHECK and the domain's list never drift apart.
    await migrate(connection.pool, upTo);

    await insertEvent(connection, '01JDIAGLEVEL00000000000001', 'diagnostics.logLevelChanged');
    await insertEvent(connection, '01JDIAGEXPORT0000000000001', 'diagnostics.logsExported');

    await expect(
      insertEvent(connection, '01JDIAGUNKNOWN000000000001', 'diagnostics.logsRead'),
    ).rejects.toMatchObject({ constraint: 'audit_events_kind_known' });
  });

  it('takes every kind the domain knew when it was written', async () => {
    const known = AUDIT_EVENT_KINDS.filter((kind) => !LATER_KINDS.has(kind));
    for (const [index, kind] of known.entries()) {
      await insertEvent(connection, `01JDIAGEVERY${String(index).padStart(14, '0')}`, kind);
    }

    const rows = await connection.pool.query(
      `SELECT count(DISTINCT "kind")::int AS "kinds" FROM "audit_events" WHERE "id" LIKE '01JDIAGEVERY%'`,
    );
    expect(rows.rows[0]?.kinds).toBe(known.length);
  });

  it('is idempotent: running it again changes nothing', async () => {
    const count = async (): Promise<unknown> =>
      (await connection.pool.query(`SELECT count(*)::int AS "events" FROM "audit_events"`)).rows[0];
    const was = await count();

    await connection.pool.query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect(await count()).toEqual(was);
  });
});
