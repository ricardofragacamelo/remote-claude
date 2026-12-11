import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0053_workflow_templates.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** The models of the product (plan 34, F6): the workflow that carries the runs of one. */
describe('migration 0053 — the workflows that carry the runs of a model', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const column = () =>
    query(
      `SELECT "data_type", "is_nullable" FROM "information_schema"."columns"
       WHERE "table_name" = 'workflows' AND "column_name" = 'template'`,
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

  it('adds a text column a workflow of a person leaves empty', async () => {
    expect((await column()).rows).toEqual([{ data_type: 'text', is_nullable: 'YES' }]);
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect((await column()).rows).toHaveLength(1);
  });
});
