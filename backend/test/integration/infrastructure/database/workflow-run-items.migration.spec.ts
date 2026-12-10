import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0049_workflow_run_items.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** The batches of a run (plan 34, B-05): one row per batch, by loop entry and place. */
describe('migration 0049 — the batches of a run', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    await query(
      `INSERT INTO workflows (id, user_id, name, created_at, updated_at) VALUES ('w1', 'u1', 'W', now(), now())`,
    ).catch(() => undefined);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  const columns = async () =>
    (
      await query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'workflow_run_items' ORDER BY ordinal_position`,
      )
    ).rows.map((row: { column_name: string }) => row.column_name);

  it('creates the table with the batch, who named it, its state and what it left', async () => {
    expect(await columns()).toEqual([
      'run_id',
      'loop_seq',
      'index',
      'loop',
      'label',
      'label_origin',
      'value',
      'status',
      'attempts',
      'visits',
      'started_at',
      'finished_at',
      'handoff',
      'verification',
      'commit',
    ]);
  });

  it('refuses a state, an origin or a count that cannot be', async () => {
    const constraints = (
      await query(
        `SELECT conname FROM pg_constraint WHERE conrelid = 'workflow_run_items'::regclass AND contype = 'c' ORDER BY conname`,
      )
    ).rows.map((row: { conname: string }) => row.conname);

    expect(constraints).toEqual([
      'workflow_run_items_counts',
      'workflow_run_items_label_origin_known',
      'workflow_run_items_status_known',
    ]);
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect(await columns()).toHaveLength(15);
  });
});
