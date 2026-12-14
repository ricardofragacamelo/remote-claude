import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0055_workflow_builder.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

const KINDS = ['workflow.builderOpened', 'workflow.builderProposed', 'workflow.builderClosed'];

/** The workflow assistant of the editor (plan 38, B-05, D-16). */
describe('migration 0055 — the origin of the assistant, and its facts in the trail', () => {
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
  const origin = (id: string, kind: string) =>
    query(
      `INSERT INTO "session_origins"
         ("engine", "conversation_id", "session_id", "user_id", "workspace_path", "opened_at",
          "origin_kind")
       VALUES ('test', $1, $1, 'auth|owner', '/home/someone/app', now(), $2)`,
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

  it('keeps the session of the assistant as `builder`, and still refuses an unknown origin — S-12', async () => {
    await expect(origin('c-builder', 'builder')).resolves.toBeDefined();
    await expect(origin('c-human', 'human')).resolves.toBeDefined();
    await expect(origin('c-robot', 'robot')).rejects.toThrow(/session_origins_origin_kind_known/);
    const row = await query(
      `SELECT "origin_kind", "workflow_run_id", "depth" FROM "session_origins"
       WHERE "conversation_id" = 'c-builder'`,
    );
    expect(row.rows[0]).toEqual({ origin_kind: 'builder', workflow_run_id: null, depth: 0 });
  });

  it('takes the three facts of the assistant in the trail — S-59', async () => {
    const kinds = await constraint('audit_events_kind_known');
    for (const kind of KINDS) {
      expect(kinds).toContain(`'${kind}'`);
    }
    expect(kinds).toContain("'permission.handedOver'");
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect(await constraint('session_origins_origin_kind_known')).toContain("'builder'");
    const kept = await query(`SELECT count(*)::int AS n FROM "session_origins"`);
    expect(kept.rows[0]?.n).toBe(2);
  });
});
