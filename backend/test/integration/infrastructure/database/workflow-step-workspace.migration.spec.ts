import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0045_workflow_step_workspace.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** The folder of a step's session (plan 32, B-38): what "Watch" opens the session in. */
describe('migration 0045 — the folder of the session of a step', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const column = () =>
    query(
      `SELECT "data_type", "is_nullable" FROM "information_schema"."columns"
       WHERE "table_name" = 'workflow_run_steps' AND "column_name" = 'session_workspace'`,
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

  it('adds a text column that a step without a session leaves empty', async () => {
    const found = await column();

    expect(found.rows).toEqual([{ data_type: 'text', is_nullable: 'YES' }]);
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect((await column()).rows).toHaveLength(1);
  });
});
