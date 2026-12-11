import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0051_workflow_run_guidance.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** What a person told the next batch of a run (plan 34, B-17): kept until that batch starts. */
describe('migration 0051 — the guidance for the next batch', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const column = () =>
    query(
      `SELECT "data_type", "is_nullable" FROM "information_schema"."columns"
       WHERE "table_name" = 'workflow_runs' AND "column_name" = 'next_guidance'`,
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

  it('adds a text column a run with nothing waiting leaves empty', async () => {
    expect((await column()).rows).toEqual([{ data_type: 'text', is_nullable: 'YES' }]);
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect((await column()).rows).toHaveLength(1);
  });
});
