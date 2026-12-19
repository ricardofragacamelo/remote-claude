import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = path.resolve(
  __dirname,
  '../../../../src/infrastructure/database/migrations/0060_workflow_test_data.sql',
);

/** The test cases, the agent of a step and the index of the statistics (plan 42, F1–F2). */
describe('migration 0060 — the test cases and the agent of a step', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let counter = 0;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const testCase = (values: Record<string, unknown> = {}) => {
    counter += 1;
    const row = {
      id: `c-${String(counter)}`,
      workflow_id: 'wf-1',
      user_id: 'auth|owner',
      name: 'happy',
      created_at: '2026-12-19T10:00:00Z',
      updated_at: '2026-12-19T10:00:00Z',
      ...values,
    };
    const names = Object.keys(row);
    return query(
      `INSERT INTO workflow_test_cases (${names.join(', ')})
       VALUES (${names.map((_, index) => `$${String(index + 1)}`).join(', ')})`,
      Object.values(row),
    );
  };

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    await query(
      `INSERT INTO workflows (id, user_id, name, created_at, updated_at)
       VALUES ('wf-1', 'auth|owner', 'W', now(), now()), ('wf-2', 'auth|owner', 'W2', now(), now())`,
    );
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('keeps a case with empty inputs, answers and failures, and no way expected, by default', async () => {
    await testCase({ id: 'first' });
    const rows = await query(
      `SELECT inputs, choices, failures, from_step, expected_path FROM workflow_test_cases WHERE id = 'first'`,
    );
    expect(rows.rows).toEqual([
      { inputs: {}, choices: [], failures: [], from_step: null, expected_path: null },
    ]);
  });

  it('refuses a name taken in the workflow, and takes it in another — S-33', async () => {
    await testCase({ name: 'twice' });
    await expect(testCase({ name: 'twice' })).rejects.toThrow(
      /workflow_test_cases_workflow_name_key/,
    );
    await expect(testCase({ workflow_id: 'wf-2', name: 'twice' })).resolves.toBeDefined();
  });

  it('refuses an empty or too long name and fields of the wrong shape', async () => {
    await expect(testCase({ name: '' })).rejects.toThrow(/name_length/);
    await expect(testCase({ name: 'x'.repeat(81) })).rejects.toThrow(/name_length/);
    await expect(testCase({ name: 'a', inputs: '[]' })).rejects.toThrow(/inputs_object/);
    await expect(testCase({ name: 'b', choices: '{}' })).rejects.toThrow(/choices_array/);
    await expect(testCase({ name: 'c', failures: '{}' })).rejects.toThrow(/failures_array/);
    await expect(testCase({ name: 'd', expected_path: '{}' })).rejects.toThrow(
      /expected_path_array/,
    );
  });

  it('goes with its workflow', async () => {
    await testCase({ workflow_id: 'wf-2', name: 'gone' });
    await query(`DELETE FROM workflows WHERE id = 'wf-2'`);
    const rows = await query(
      `SELECT count(*)::int AS n FROM workflow_test_cases WHERE workflow_id = 'wf-2'`,
    );
    expect(rows.rows[0]).toEqual({ n: 0 });
  });

  it('gives a step its agent, NULL by default, and the runs the index of the statistics', async () => {
    const column = await query(
      `SELECT data_type, is_nullable FROM information_schema.columns
       WHERE table_name = 'workflow_run_steps' AND column_name = 'agent'`,
    );
    expect(column.rows).toEqual([{ data_type: 'jsonb', is_nullable: 'YES' }]);
    const index = await query(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'workflow_runs_stats_idx'`,
    );
    expect(index.rows[0]?.indexdef).toContain('finished_at DESC');
    expect(index.rows[0]?.indexdef).toContain("origin = 'native'");
  });

  it('runs twice to the same end, and says how to undo it', async () => {
    await expect(query(readFileSync(MIGRATION, 'utf8'))).resolves.toBeDefined();
    expect(readFileSync(MIGRATION, 'utf8')).toContain('Reversal plan');
  });
});
