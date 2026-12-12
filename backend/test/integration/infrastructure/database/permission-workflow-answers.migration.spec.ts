import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0054_permission_workflow_answers.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

const NEW_COLUMNS = ['answered_by', 'handed_over_reason', 'handled_by', 'recommendation'];

/** The reversal plan the migration writes in its header. */
const REVERSAL = `ALTER TABLE "permission_requests" DROP COLUMN "handled_by", DROP COLUMN "recommendation",
  DROP COLUMN "handed_over_reason", DROP COLUMN "answered_by"`;

/** Questions and plans a workflow answers (plan 35, B-08). */
describe('migration 0054 — what a workflow answered, and what it handed back', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const columns = () =>
    query(
      `SELECT "column_name", "data_type" FROM "information_schema"."columns"
       WHERE "table_name" = 'permission_requests' AND "column_name" = ANY($1)
       ORDER BY "column_name"`,
      [NEW_COLUMNS],
    );
  const constraint = async (name: string): Promise<string | undefined> => {
    const found = await query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1`,
      [name],
    );
    return found.rows[0]?.def as string | undefined;
  };
  const insert = (id: string, reason: string | null = null) =>
    query(
      `INSERT INTO "permission_requests"
         ("id", "user_id", "session_id", "tool_name", "input", "risk_hint", "status",
          "requested_at", "expires_at", "handed_over_reason")
       VALUES ($1, 'auth|owner', 's-1', 'AskUserQuestion', '{}', 'read', 'pending', now(), now(), $2)`,
      [id, reason],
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

  it('adds the four columns, and a row that says nothing of them keeps them empty — S-37', async () => {
    expect((await columns()).rows).toEqual([
      { column_name: 'answered_by', data_type: 'jsonb' },
      { column_name: 'handed_over_reason', data_type: 'text' },
      { column_name: 'handled_by', data_type: 'jsonb' },
      { column_name: 'recommendation', data_type: 'jsonb' },
    ]);
    await insert('older');
    const row = await query(`SELECT * FROM "permission_requests" WHERE "id" = 'older'`);
    expect(row.rows[0]).toMatchObject({
      handled_by: null,
      recommendation: null,
      handed_over_reason: null,
      answered_by: null,
    });
  });

  it('takes `workflow` as a via, a known reason only, and the three facts in the trail', async () => {
    expect(await constraint('permission_requests_via_known')).toContain("'workflow'");
    await expect(insert('reason-ok', 'lowConfidence')).resolves.toBeDefined();
    await expect(insert('reason-bad', 'bored')).rejects.toThrow(
      /permission_requests_handed_over_reason_known/,
    );
    const kinds = await constraint('audit_events_kind_known');
    for (const kind of [
      'permission.workflowClaimed',
      'permission.workflowAnswered',
      'permission.handedOver',
    ]) {
      expect(kinds).toContain(`'${kind}'`);
    }
  });

  it('changes nothing when it runs again, and comes back after its reversal', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
    expect((await columns()).rows).toHaveLength(4);

    await query(REVERSAL);
    expect((await columns()).rows).toHaveLength(0);
    const kept = await query(`SELECT count(*)::int AS n FROM "permission_requests"`);
    expect(kept.rows[0]?.n).toBe(2);

    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
    expect((await columns()).rows).toHaveLength(4);
  });
});
