import { gzipSync } from 'node:zlib';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleRunRetentionStore } from '@adapter/outbound/persistence/workflow/drizzle-run-retention.store';
import { DrizzleRunSnapshots } from '@adapter/outbound/persistence/workflow/drizzle-run-snapshots';
import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { RunRetentionSweep } from '@application/workflow';
import type { RunStatus } from '@domain/workflow';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  WORKFLOW_STRANGER,
  aRun,
  aStep,
  aVersion,
  anId,
} from '../../../../../support/builders/workflow.builder';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

const DAY = 86_400_000;

/**
 * What an export reads and what the retention removes, against a real PostgreSQL (plan 33, B-05,
 * B-11): one instant per export, one transaction per removed run.
 */
describe('the snapshots and the retention of runs', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let runs: DrizzleWorkflowRunRepository;
  let snapshots: DrizzleRunSnapshots;
  let store: DrizzleRunRetentionStore;
  let workflows: DrizzleWorkflowRepository;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    const context = aPersistenceContext(connection.db);
    runs = new DrizzleWorkflowRunRepository(context);
    snapshots = new DrizzleRunSnapshots(context);
    store = new DrizzleRunRetentionStore(context);
    workflows = new DrizzleWorkflowRepository(context);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  beforeEach(async () => {
    await connection.db.execute(sql`TRUNCATE TABLE workflows, workflow_runs, decisions CASCADE`);
    await connection.db.execute(sql`DELETE FROM workflow_versions`);
  });

  /** A workflow whose latest version keeps its runs by [keep]. */
  async function workflowKeeping(keep: string | number | null) {
    const runsLine = keep === null ? '' : `runs: { keep: ${JSON.stringify(keep)} }\n`;
    const source = `format: remote-claude/workflow@1\nname: Keep\n${runsLine}trigger: { on: manual }\nsteps:\n  a: { action: notify, message: m }\n`;
    const parsed = { runs: keep === null ? undefined : { keep } };
    const workflow = await workflows.create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Keep' },
      { ...aVersion(), source, parsed },
    );
    return { workflowId: workflow.id, versionId: workflow.latest.id };
  }

  /** A run of [where], created [daysAgo] days ago, in [status]. */
  async function runOf(
    where: { workflowId: string | null; versionId: string },
    daysAgo: number,
    status: RunStatus = 'succeeded',
    imported = false,
  ): Promise<string> {
    const at = new Date(WORKFLOW_NOW.getTime() - daysAgo * DAY);
    const run = aRun(where.workflowId, where.versionId, { createdAt: at });
    await runs.create(run, null);
    await connection.db.execute(sql`
      UPDATE workflow_runs SET status = ${status},
        finished_at = ${status === 'succeeded' ? at : null},
        origin = ${imported ? 'imported' : 'native'},
        origin_run_id = ${imported ? `origin-${run.id}` : null},
        content_hash = ${imported ? `sha256:${run.id}` : null},
        imported_at = ${imported ? at : null},
        imported_by = ${imported ? WORKFLOW_OWNER : null}
      WHERE id = ${run.id}`);
    return run.id;
  }

  const rowVersionOf = async (runId: string) => (await runs.read(runId, null))?.rowVersion ?? 0;
  const ids = async () =>
    (
      await connection.db.execute<{ id: string }>(sql`SELECT id FROM workflow_runs ORDER BY id`)
    ).rows.map((row) => row.id);
  const sweep = () => new RunRetentionSweep(store, new FixedClock(WORKFLOW_NOW)).sweep();

  describe('the snapshot — B-05', () => {
    it('reads the run, its timeline in order, its version and its logs, only for its owner — S-06, S-07', async () => {
      const where = await workflowKeeping(null);
      const runId = await runOf(where, 0);
      await runs.transition(runId, await rowVersionOf(runId), { steps: [aStep(2), aStep(1)] });
      await connection.db.execute(sql`
        INSERT INTO workflow_run_logs (run_id, name, content, original_size, truncated)
        VALUES (${runId}, 'check-1-1', ${gzipSync(Buffer.from('hello log'))}, 9, false)`);

      const snapshot = await snapshots.open(runId, WORKFLOW_OWNER);
      const chunks: Uint8Array[] = [];
      for await (const chunk of snapshot?.log('check-1-1') ?? []) {
        chunks.push(chunk);
      }
      await snapshot?.close();

      expect(snapshot?.run.steps.map((step) => step.seq)).toEqual([1, 2]);
      expect(snapshot?.version.source).toContain('name: Keep');
      expect(snapshot?.logs).toEqual([{ name: 'check-1-1', size: 9, truncated: false }]);
      expect(Buffer.concat(chunks).toString('utf8')).toBe('hello log');
      expect(await snapshots.open(runId, WORKFLOW_STRANGER)).toBeNull();
      expect(await snapshots.open('nope', WORKFLOW_OWNER)).toBeNull();
      expect(
        (await snapshots.heads([runId, 'nope'], WORKFLOW_OWNER)).get(runId)?.size,
      ).toBeGreaterThan(9);
      expect((await snapshots.heads([runId], WORKFLOW_STRANGER)).size).toBe(0);
      expect((await snapshots.heads([], WORKFLOW_OWNER)).size).toBe(0);
    });

    it('sees a transition written meanwhile neither whole nor half: the instant it opened — S-09', async () => {
      const where = await workflowKeeping(null);
      const runId = await runOf(where, 0, 'running');
      const snapshot = await snapshots.open(runId, WORKFLOW_OWNER);
      try {
        await runs.transition(runId, await rowVersionOf(runId), {
          status: 'succeeded',
          costAmount: '9',
          steps: [aStep(1, { status: 'succeeded' })],
        });

        expect(snapshot?.run.status).toBe('running');
        expect(snapshot?.run.steps).toEqual([]);
      } finally {
        await snapshot?.close();
      }
      const after = await snapshots.open(runId, WORKFLOW_OWNER);
      await after?.close();
      expect(after?.run.status).toBe('succeeded');
      expect(after?.run.steps).toHaveLength(1);
    });

    it('reads an imported run as a native one, with where it came from — S-10', async () => {
      const where = await workflowKeeping(null);
      const runId = await runOf(where, 0, 'succeeded', true);

      const snapshot = await snapshots.open(runId, WORKFLOW_OWNER);
      await snapshot?.close();

      expect(snapshot?.run.origin).toBe('imported');
      expect(snapshot?.run.imported).toMatchObject({
        originRunId: `origin-${runId}`,
        importedBy: WORKFLOW_OWNER,
      });
    });

    it('still reads a run the retention removes while it is open — S-54', async () => {
      const where = await workflowKeeping(1);
      const old = await runOf(where, 2);
      await runOf(where, 1);
      const snapshot = await snapshots.open(old, WORKFLOW_OWNER);

      expect((await sweep()).removed).toEqual([old]);
      expect(snapshot?.run.id).toBe(old);
      expect(snapshot?.version.source).toContain('name: Keep');
      await snapshot?.close();
      expect(await snapshots.open(old, WORKFLOW_OWNER)).toBeNull();
    });
  });

  describe('the retention — B-11', () => {
    it('removes the oldest past keep 3, with its timeline, decisions, remediations and logs — S-46', async () => {
      const where = await workflowKeeping(3);
      const oldest = await runOf(where, 4);
      await runs.transition(oldest, await rowVersionOf(oldest), {
        steps: [aStep(1)],
        remediation: {
          id: anId(),
          errorSeq: null,
          action: 'pause',
          text: null,
          by: WORKFLOW_OWNER,
          from: 'web',
          at: WORKFLOW_NOW,
          outcome: 'applied',
        },
      });
      await connection.db.execute(sql`
        INSERT INTO workflow_run_logs (run_id, name, content, original_size, truncated)
        VALUES (${oldest}, 'check-1-1', ${gzipSync(Buffer.from('x'))}, 1, false)`);
      await connection.db.execute(sql`
        INSERT INTO decisions (id, user_id, idempotency_key, source, source_ref, title, questions, evidence, status, answer, created_at, closed_at)
        VALUES (${anId()}, ${WORKFLOW_OWNER}, 'k1', 'workflow', ${JSON.stringify({ runId: oldest })}::jsonb, 't', '[]', '[]', 'answered', '{}', ${WORKFLOW_NOW}, ${WORKFLOW_NOW})`);
      const kept = [await runOf(where, 3), await runOf(where, 2), await runOf(where, 1)];

      expect((await sweep()).removed).toEqual([oldest]);
      expect(await ids()).toEqual([...kept].sort());
      for (const table of ['workflow_run_steps', 'workflow_remediations', 'workflow_run_logs']) {
        const left = await connection.db.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)} WHERE run_id = ${oldest}`,
        );
        expect(left.rows[0]?.n).toBe(0);
      }
      expect((await connection.db.execute(sql`SELECT 1 FROM decisions`)).rows).toEqual([]);
    });

    it('removes by days the one of 31 and keeps the one of 29 — S-47', async () => {
      const where = await workflowKeeping('30d');
      const old = await runOf(where, 31);
      const young = await runOf(where, 29);

      expect((await sweep()).removed).toEqual([old]);
      expect(await ids()).toEqual([young]);
    });

    it.each(['running', 'waiting', 'paused', 'queued'] as const)(
      'keeps an oldest one %s, and no other leaves in its place — S-48',
      async (status) => {
        const where = await workflowKeeping(3);
        await runOf(where, 4, status);
        await runOf(where, 3);
        await runOf(where, 2);
        await runOf(where, 1);

        expect((await sweep()).removed).toEqual([]);
        expect(await ids()).toHaveLength(4);
      },
    );

    it('counts the imported apart: 3 native and 3 imported with keep 3 remove nothing — S-49', async () => {
      const where = await workflowKeeping(3);
      for (const days of [6, 5, 4]) {
        await runOf(where, days, 'succeeded', true);
      }
      for (const days of [3, 2, 1]) {
        await runOf(where, days);
      }

      expect((await sweep()).removed).toEqual([]);
    });

    it('keeps the imported of a loose version by the default of the installation, per user — S-50, S-51', async () => {
      const loose = { ...aVersion(), id: anId('01JWV'), number: 1 };
      await connection.db.execute(sql`
        INSERT INTO workflow_versions (id, workflow_id, number, source, content_hash, format, parsed, valid, errors, warnings, origin, created_at, created_by)
        VALUES (${loose.id}, NULL, 1, 'x', 'sha256:loose', 'remote-claude/workflow@1', NULL, true, '[]', '[]', 'import', ${WORKFLOW_NOW}, ${WORKFLOW_OWNER})`);
      const where = { workflowId: null, versionId: loose.id };
      const created: string[] = [];
      for (let index = 0; index < 51; index += 1) {
        created.push(await runOf(where, 60 - index, 'succeeded', true));
      }

      expect((await sweep()).removed).toEqual([created[0]]);
      expect(
        (await connection.db.execute(sql`SELECT 1 FROM workflow_versions WHERE id = ${loose.id}`))
          .rows,
      ).toHaveLength(1);

      await connection.db.execute(
        sql`DELETE FROM workflow_runs WHERE version_id = ${loose.id} AND id <> ${created[1] ?? ''}`,
      );
      await connection.db.execute(
        sql`UPDATE workflow_runs SET created_at = ${new Date(0)} WHERE id = ${created[1] ?? ''}`,
      );
      expect(await store.remove(created[1] ?? '')).toBe(true);
      expect(
        (await connection.db.execute(sql`SELECT 1 FROM workflow_versions WHERE id = ${loose.id}`))
          .rows,
      ).toEqual([]);
    });

    it('says when a run leaves — S-52', async () => {
      const byDays = await workflowKeeping('30d');
      const soon = await runOf(byDays, 25);
      const byCount = await workflowKeeping(2);
      const oldest = await runOf(byCount, 2);
      await runOf(byCount, 1);
      const retention = new RunRetentionSweep(store, new FixedClock(WORKFLOW_NOW));

      expect(await retention.noticeOf(soon)).toEqual({
        leavesAt: new Date(WORKFLOW_NOW.getTime() + 5 * DAY),
        leavesWithNextRun: false,
      });
      expect(await retention.noticeOf(oldest)).toEqual({ leavesAt: null, leavesWithNextRun: true });
      expect(await retention.noticeOf('nope')).toBeNull();
    });

    it('undoes only the run that failed, and goes on with the others — S-53', async () => {
      const where = await workflowKeeping(1);
      const first = await runOf(where, 3);
      const second = await runOf(where, 2);
      await runOf(where, 1);
      await connection.db.execute(sql`
        CREATE OR REPLACE FUNCTION refuse_run_delete() RETURNS trigger AS $$
        BEGIN IF OLD.id = ${sql.raw(`'${first}'`)} THEN RAISE EXCEPTION 'refused'; END IF; RETURN OLD; END $$ LANGUAGE plpgsql`);
      await connection.db.execute(
        sql`CREATE TRIGGER refuse_run_delete BEFORE DELETE ON workflow_runs FOR EACH ROW EXECUTE FUNCTION refuse_run_delete()`,
      );
      try {
        const pass = await sweep();

        expect(pass.removed).toEqual([second]);
        expect(pass.failed.map((failure) => failure.runId)).toEqual([first]);
        expect(await ids()).toContain(first);
      } finally {
        await connection.db.execute(sql`DROP TRIGGER refuse_run_delete ON workflow_runs`);
      }
    });

    it('removes nothing on a second pass right after — S-55', async () => {
      const where = await workflowKeeping(1);
      await runOf(where, 2);
      await runOf(where, 1);

      expect((await sweep()).removed).toHaveLength(1);
      expect((await sweep()).removed).toEqual([]);
      expect(await store.remove('nope')).toBe(false);
    });
  });
});
