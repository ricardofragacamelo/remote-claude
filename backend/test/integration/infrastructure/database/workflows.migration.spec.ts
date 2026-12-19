import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const NOW = '2026-12-07T10:00:00Z';

/** The migration of the workflows (plan 32, B-11): the tables, their constraints and the cascades. */
describe('migration 0041 — the workflows', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  async function workflow(id: string): Promise<void> {
    await query(
      `INSERT INTO workflows (id, user_id, name, created_at, updated_at) VALUES ($1, 'u', 'w', $2, $2)`,
      [id, NOW],
    );
    await query(
      `INSERT INTO workflow_versions (id, workflow_id, number, source, content_hash, format, valid, errors, warnings, origin, created_at, created_by)
       VALUES ($1, $2, 1, 's', 'h', 'f', true, '[]', '[]', 'editor', $3, 'u')`,
      [`v-${id}`, id, NOW],
    );
  }

  async function run(id: string, workflowId: string, status = 'queued'): Promise<void> {
    await query(
      `INSERT INTO workflow_runs (id, user_id, workflow_id, version_id, version, workflow_name, origin, trigger, inputs, status, depth, limits, cost_unit, created_at)
       VALUES ($1, 'u', $2, $3, 1, 'w', 'native', '{}', '{}', $4, 0, '{}', 'usd', $5)`,
      [id, workflowId, `v-${workflowId}`, status, NOW],
    );
  }

  it('creates every table, and the columns of the origin of a session — S-44', async () => {
    const { rows } = await query(
      `SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'workflow%' ORDER BY table_name`,
    );
    const origin = await query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'session_origins' AND column_name IN ('origin_kind', 'workflow_run_id', 'item_index', 'depth') ORDER BY column_name`,
    );

    expect(rows.map((row: { table_name: string }) => row.table_name)).toEqual([
      'workflow_activations',
      // The deliveries of plan 37 (migration 0057).
      'workflow_deliveries',
      'workflow_held_triggers',
      'workflow_remediations',
      'workflow_run_decisions',
      // The batches of plan 34 (migration 0049) — every migration runs before this suite.
      'workflow_run_items',
      'workflow_run_logs',
      'workflow_run_steps',
      'workflow_runs',
      // The schedules of plan 37 (migration 0059).
      'workflow_schedules',
      'workflow_settings',
      // The test cases of plan 42 (migration 0060).
      'workflow_test_cases',
      'workflow_trigger_keys',
      'workflow_versions',
      'workflow_waits',
      'workflows',
    ]);
    expect(origin.rows.map((row: { column_name: string }) => row.column_name)).toEqual([
      'depth',
      'item_index',
      'origin_kind',
      'workflow_run_id',
    ]);
  });

  it('refuses a state outside the list, a second version of one number and a second key of one event — S-44', async () => {
    await workflow('w-check');
    await expect(run('r-bad', 'w-check', 'done')).rejects.toThrow(/workflow_runs_status_known/);
    await expect(
      query(
        `INSERT INTO workflow_versions (id, workflow_id, number, source, content_hash, format, valid, errors, warnings, origin, created_at, created_by)
         VALUES ('v-dup', 'w-check', 1, 's', 'h', 'f', true, '[]', '[]', 'editor', $1, 'u')`,
        [NOW],
      ),
    ).rejects.toThrow(/workflow_versions_workflow_id_number_key/);
    await run('r-key', 'w-check');
    await query(`INSERT INTO workflow_trigger_keys VALUES ('w-check', 'e1', 'r-key', $1)`, [NOW]);
    await expect(
      query(`INSERT INTO workflow_trigger_keys VALUES ('w-check', 'e1', 'r-key', $1)`, [NOW]),
    ).rejects.toThrow(/duplicate key/);
    await expect(
      query(
        `INSERT INTO session_origins (engine, conversation_id, session_id, user_id, workspace_path, opened_at, origin_kind) VALUES ('c', 'x', 's', 'u', '/w', $1, 'robot')`,
        [NOW],
      ),
    ).rejects.toThrow(/session_origins_origin_kind_known/);
  });

  it('removes the versions with the workflow, and the timeline, the remediations and the links with the run — S-45', async () => {
    await workflow('w-gone');
    await run('r-gone', 'w-gone');
    await query(
      `INSERT INTO workflow_run_steps (run_id, seq, step, action, visit, attempt, status) VALUES ('r-gone', 1, 's', 'notify', 1, 1, 'running')`,
    );
    await query(
      `INSERT INTO workflow_remediations (id, run_id, action, by, at) VALUES ('m1', 'r-gone', 'retry', 'u', $1)`,
      [NOW],
    );
    await query(
      `INSERT INTO workflow_run_decisions (decision_id, run_id, step_seq, step) VALUES ('d1', 'r-gone', 1, 's')`,
    );
    await query(`INSERT INTO workflow_waits (run_id, kind) VALUES ('r-gone', 'decision')`);

    await query(`DELETE FROM workflow_runs WHERE id = 'r-gone'`);
    const left = await query(
      `SELECT (SELECT count(*) FROM workflow_run_steps WHERE run_id = 'r-gone') + (SELECT count(*) FROM workflow_remediations WHERE run_id = 'r-gone') + (SELECT count(*) FROM workflow_run_decisions WHERE run_id = 'r-gone') + (SELECT count(*) FROM workflow_waits WHERE run_id = 'r-gone') AS n`,
    );
    expect(Number(left.rows[0].n)).toBe(0);

    await query(`DELETE FROM workflows WHERE id = 'w-gone'`);
    expect(
      (await query(`SELECT count(*) AS n FROM workflow_versions WHERE workflow_id = 'w-gone'`))
        .rows[0].n,
    ).toBe('0');
  });

  it('migrates again without a change — idempotent', async () => {
    await expect(migrate(connection.pool)).resolves.not.toThrow();
  });
});
