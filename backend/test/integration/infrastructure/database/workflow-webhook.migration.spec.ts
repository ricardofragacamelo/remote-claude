import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

/** The webhook of workflows (plan 37, F2): the answer kept with a delivery (D-39). */
describe('migration 0058 — the answer of a webhook', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const answerColumn = async () =>
    (
      await connection.pool.query(
        `SELECT data_type, is_nullable FROM information_schema.columns
         WHERE table_name = 'workflow_deliveries' AND column_name = 'answer'`,
      )
    ).rows;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('adds a nullable jsonb answer at the end of the deliveries, and is idempotent', async () => {
    expect(await answerColumn()).toEqual([{ data_type: 'jsonb', is_nullable: 'YES' }]);
    await connection.pool.query(
      'ALTER TABLE "workflow_deliveries" ADD COLUMN IF NOT EXISTS "answer" jsonb',
    );
    await migrate(connection.pool);
    expect(await answerColumn()).toHaveLength(1);
  });
});
