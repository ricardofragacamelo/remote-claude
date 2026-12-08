import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0046_workflow_parsed_order.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** Steps written so that `jsonb` would put the last one first — it orders shorter keys before. */
const PARSED = { steps: { first: { action: 'wait' }, again: { action: 'wait' }, tell: {} } };

/**
 * The structure of a version in the order it was written (plan 32, B-45): the first step is the
 * entry, and a step with no `next` goes on to the one after it.
 */
describe('migration 0046 — the structure of a version keeps its order', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const type = async () =>
    (
      await query(
        `SELECT "data_type" FROM "information_schema"."columns"
         WHERE "table_name" = 'workflow_versions' AND "column_name" = 'parsed'`,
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

  it('keeps the keys of the steps in the order they were written', async () => {
    expect(await type()).toEqual([{ data_type: 'json' }]);
    await query(
      `INSERT INTO "workflow_versions" ("id", "number", "source", "content_hash", "format", "parsed",
         "valid", "errors", "warnings", "origin", "created_at", "created_by")
       VALUES ('v1', 1, 's', 'h', 'remote-claude/workflow@1', $1, true, '[]', '[]', 'editor', now(), 'u')`,
      [JSON.stringify(PARSED)],
    );

    const read = await query(`SELECT "parsed" FROM "workflow_versions" WHERE "id" = 'v1'`);
    expect(Object.keys((read.rows[0] as { parsed: typeof PARSED }).parsed.steps)).toEqual([
      'first',
      'again',
      'tell',
    ]);
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect(await type()).toEqual([{ data_type: 'json' }]);
  });
});
