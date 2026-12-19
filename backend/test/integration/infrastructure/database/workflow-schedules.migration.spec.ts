import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUDIT_EVENT_KINDS } from '@domain/audit';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

/** The schedules of workflows (plan 37, F3): one row per scheduled workflow that is on, and its kind. */
describe('migration 0059 — the schedules of the workflows', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const schedule = (values: Record<string, unknown> = {}) => {
    const row = {
      workflow_id: 'wf-1',
      user_id: 'auth|owner',
      version: 1,
      cron: '0 9 * * *',
      timezone: 'UTC',
      next_fire_at: '2026-12-08T09:00:00Z',
      last_evaluated_at: '2026-12-07T09:05:00Z',
      ...values,
    };
    const names = Object.keys(row);
    return query(
      `INSERT INTO workflow_schedules (${names.join(', ')})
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

  it('keeps one row per workflow, with no misses and no time fired at first', async () => {
    await schedule();
    const rows = await query('SELECT missed, last_fired_at FROM workflow_schedules');
    expect(rows.rows).toEqual([{ missed: [], last_fired_at: null }]);
    await expect(schedule()).rejects.toThrow(/workflow_schedules_pkey/);
  });

  it('refuses a version under one, a cron out of its length, a zone too long, and twenty-one misses', async () => {
    await expect(schedule({ workflow_id: 'wf-2', version: 0 })).rejects.toThrow(/version_positive/);
    await expect(schedule({ workflow_id: 'wf-2', cron: '* * *' })).rejects.toThrow(/cron_length/);
    await expect(schedule({ workflow_id: 'wf-2', timezone: 'x'.repeat(65) })).rejects.toThrow(
      /timezone_length/,
    );
    const many = JSON.stringify(Array.from({ length: 21 }, () => ({ at: 'x' })));
    await expect(schedule({ workflow_id: 'wf-2', missed: many })).rejects.toThrow(/missed_bounded/);
    await expect(schedule({ workflow_id: 'wf-2', missed: '{}' })).rejects.toThrow(/missed_bounded/);
  });

  it('goes with its workflow, and finds the due rows by their next time', async () => {
    await query(`DELETE FROM workflows WHERE id = 'wf-1'`);
    expect((await query('SELECT * FROM workflow_schedules')).rows).toEqual([]);
    const indexes = await query(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'workflow_schedules' ORDER BY indexname`,
    );
    expect(indexes.rows.map((row: { indexname: string }) => row.indexname)).toEqual([
      'workflow_schedules_next_fire_at_idx',
      'workflow_schedules_pkey',
      'workflow_schedules_user_id_idx',
    ]);
  });

  it('takes the kind of a missed time in the trail, and is idempotent', async () => {
    expect(AUDIT_EVENT_KINDS).toContain('workflow.scheduleMissed');
    await query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ('01JSCHED0EVENT000000000001', 'auth|owner', 'workflow.scheduleMissed', 'wf-1', 'W', now())`,
    );
    await migrate(connection.pool);
    const columns = await query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'workflow_schedules'`,
    );
    expect(columns.rows).toHaveLength(9);
  });
});
