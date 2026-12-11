import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0052_workflow_run_git.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** Git and the folder of the work of a run (plan 34, F4). */
describe('migration 0052 — git and the folder of the work of a run', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const columns = () =>
    query(
      `SELECT "column_name", "data_type" FROM "information_schema"."columns"
       WHERE "table_name" = 'workflow_runs' AND "column_name" IN ('work_folder', 'git')
       ORDER BY "column_name"`,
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

  it('adds the folder a run holds and what it did with git', async () => {
    expect((await columns()).rows).toEqual([
      { column_name: 'git', data_type: 'jsonb' },
      { column_name: 'work_folder', data_type: 'text' },
    ]);
  });

  it('keeps one unfinished run per folder, and takes workflow.committed in the trail', async () => {
    const index = await query(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'workflow_runs_work_folder_busy'`,
    );
    expect(index.rows[0]?.indexdef).toMatch(/UNIQUE INDEX.*work_folder.*finished_at IS NULL/);
    const check = await query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'audit_events_kind_known'`,
    );
    expect(check.rows[0]?.def).toContain("'workflow.committed'");
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect((await columns()).rows).toHaveLength(2);
  });
});
