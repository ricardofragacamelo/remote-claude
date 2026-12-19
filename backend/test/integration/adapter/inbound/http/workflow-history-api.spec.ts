import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';

const FLOW = `format: remote-claude/workflow@1
name: History
trigger: { on: manual }
steps:
  a: { action: notify, message: a }
  b: { action: notify, message: b }
`;

/** One step of a seeded run: its name, how it ended, how long, what it cost, its agent. */
interface Seeded {
  readonly step: string;
  readonly status?: 'succeeded' | 'failed' | 'running';
  readonly ms?: number;
  readonly cost?: string | null;
  readonly agent?: { engine: string; model: string; effort: string | null } | null;
  readonly code?: string | null;
  readonly started?: boolean;
}

/** How a seeded run came about. */
interface RunOptions {
  readonly at?: number;
  readonly version?: number;
  readonly trigger?: string;
  readonly origin?: 'native' | 'imported';
  readonly status?: string;
}

/** The columns of a seeded run: an imported one with its origin, one in course with no end. */
function runColumns(id: string, options: RunOptions, at: Date) {
  const imported = options.origin === 'imported';
  const status = options.status ?? 'succeeded';
  return {
    at,
    origin: options.origin ?? 'native',
    trigger: JSON.stringify({ on: options.trigger ?? 'manual' }),
    status,
    version: options.version ?? 1,
    finishedAt: status === 'running' ? null : at,
    originRunId: imported ? `origin-${id}` : null,
    contentHash: imported ? 'sha256:x' : null,
    importedAt: imported ? at : null,
    importedBy: imported ? SUBJECT : null,
  };
}

/** The error a seeded step that failed keeps — none when said so. */
function errorOf(step: Seeded): string | null {
  if (step.status !== 'failed' || step.code === null) {
    return null;
  }
  return JSON.stringify({ kind: step.code ?? 'sessionFailed' });
}

/** The columns of a seeded step: its times from the run's, its cost, its error, its agent. */
function stepColumns(step: Seeded, at: Date) {
  const status = step.status ?? 'succeeded';
  return {
    status,
    startedAt: step.started === false ? null : at,
    finishedAt: status === 'running' ? null : new Date(at.getTime() + (step.ms ?? 1000)),
    cost: step.cost ?? null,
    error: errorOf(step),
    agent: step.agent ? JSON.stringify(step.agent) : null,
  };
}

/** The statistics by step and the history of activations (plan 42, F2), against a real database. */
describe('the statistics by step and the history of activations', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let other: string;
  let seq = 0;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
    other = await identity.accessToken({ subject: 'auth|other' });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    await truncated(harness, sql`TRUNCATE TABLE "workflows", "workflow_settings" CASCADE`);
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const as = (bearer: string) => ({ authorization: `Bearer ${bearer}` });
  const db = () => harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  async function created(yaml = FLOW): Promise<string> {
    const response = await http().post('/workflows').set(as(token)).send({ yaml }).expect(201);
    return response.body.id as string;
  }

  /** A finished run of [workflowId] — native unless said — with [steps], finished at [at]. */
  async function seeded(
    workflowId: string,
    steps: readonly Seeded[],
    options: RunOptions = {},
  ): Promise<void> {
    seq += 1;
    const id = `run${String(seq).padStart(6, '0')}`;
    const run = runColumns(id, options, new Date(Date.UTC(2026, 11, 1, 0, 0, options.at ?? seq)));
    await db().execute(sql`
      INSERT INTO workflow_runs (id, user_id, workflow_id, version_id, version, workflow_name, origin,
        trigger, inputs, status, depth, limits, cost_unit, created_at, started_at, finished_at,
        origin_run_id, content_hash, imported_at, imported_by)
      SELECT ${id}, ${SUBJECT}, ${workflowId}, v.id, v.number, 'History', ${run.origin},
        ${run.trigger}::jsonb, '{}'::jsonb, ${run.status}, 0, '{}'::jsonb, 'usd', ${run.at},
        ${run.at}, ${run.finishedAt}, ${run.originRunId}, ${run.contentHash}, ${run.importedAt},
        ${run.importedBy}
      FROM workflow_versions v
      WHERE v.workflow_id = ${workflowId} AND v.number = ${run.version}`);
    for (const [index, step] of steps.entries()) {
      const row = stepColumns(step, run.at);
      await db().execute(sql`
        INSERT INTO workflow_run_steps (run_id, seq, step, action, visit, attempt, status,
          started_at, finished_at, cost_amount, error, agent)
        VALUES (${id}, ${index + 1}, ${step.step}, 'notify', 1, 1, ${row.status},
          ${row.startedAt}, ${row.finishedAt}, ${row.cost}, ${row.error}::jsonb, ${row.agent}::jsonb)`);
    }
  }

  async function stats(id: string, query = '', bearer = token): Promise<request.Response> {
    return http().get(`/workflows/${id}/step-stats${query}`).set(as(bearer));
  }

  describe('GET /workflows/:id/step-stats — B-07', () => {
    it('counts the failure of b in one of three runs, with durations and costs — S-45', async () => {
      const id = await created();
      await seeded(id, [
        { step: 'a', ms: 1000, cost: '0.1' },
        { step: 'b', cost: '0.2' },
      ]);
      await seeded(id, [
        { step: 'a', ms: 3000, cost: '0.3' },
        { step: 'b', status: 'failed', code: 'verificationFailed' },
      ]);
      await seeded(id, [
        { step: 'a', ms: 2000, cost: '0.2' },
        { step: 'b', cost: '0.2' },
      ]);

      const response = await stats(id);
      expect(response.status).toBe(200);
      expect(response.body.runs).toBe(3);
      expect(response.body.costUnit).toBe('usd');
      const [a, b] = response.body.steps;
      expect(a).toMatchObject({
        step: 'a',
        numbers: {
          runs: 3,
          failures: 0,
          avgDurationMs: 2000,
          p90DurationMs: 2800,
          avgCost: '0.200000000',
          p90Cost: '0.280000000',
        },
        lastFailure: null,
      });
      expect(b).toMatchObject({ step: 'b', numbers: { runs: 3, failures: 1 } });
      expect(b.lastFailure.code).toBe('verificationFailed');

      // A step with no start has no duration; a failure that kept no error, no kind of its own.
      const other = await created(FLOW.replace('name: History', 'name: Other'));
      await seeded(other, [{ step: 'a', started: false, status: 'failed', code: null }]);
      const [odd] = (await stats(other)).body.steps;
      expect(odd.numbers).toMatchObject({
        avgDurationMs: null,
        p90DurationMs: null,
        avgCost: null,
      });
      expect(odd.lastFailure.code).toBe('unknown');
    });

    it('takes runs from 1 to 50 and refuses 0 and 51 — S-46', async () => {
      const id = await created();
      expect((await stats(id, '?runs=1')).status).toBe(200);
      expect((await stats(id, '?runs=50')).status).toBe(200);
      const zero = await stats(id, '?runs=0');
      expect(zero.status).toBe(400);
      expect(zero.body.error.code).toBe('INVALID_INPUT');
      expect((await stats(id, '?runs=51')).status).toBe(400);
    });

    it('leaves out the runs in course and the imported ones — S-47', async () => {
      const id = await created();
      await seeded(id, [{ step: 'a' }]);
      await seeded(id, [{ step: 'a', status: 'running' }], { status: 'running' });
      await seeded(id, [{ step: 'a', status: 'failed' }], { origin: 'imported' });

      const response = await stats(id);
      expect(response.body.runs).toBe(1);
      expect(response.body.steps).toEqual([
        expect.objectContaining({
          step: 'a',
          numbers: expect.objectContaining({ runs: 1, failures: 0 }),
        }),
      ]);
    });

    it('answers a workflow with no run with an empty list, and another person 404 — S-48, S-49', async () => {
      const id = await created();
      const empty = await stats(id);
      expect(empty.status).toBe(200);
      expect(empty.body).toEqual({ runs: 0, costUnit: 'usd', steps: [] });

      // A run that ended before any step did is counted, with nothing to say of a step.
      await seeded(id, []);
      expect((await stats(id)).body).toEqual({ runs: 1, costUnit: 'usd', steps: [] });
      expect((await stats(id, '?trigger=manual')).body.runs).toBe(1);
      expect((await stats(id, '?trigger=schedule')).body.runs).toBe(0);

      const theirs = await stats(id, '', other);
      expect(theirs.status).toBe(404);
      expect(theirs.body.error.code).toBe('WORKFLOW_NOT_FOUND');
    });

    it('reads 50 runs of 30 steps within the ceiling, through the index — S-50', async () => {
      const id = await created();
      const steps = Array.from({ length: 30 }, (_, index) => ({
        step: `s${String(index)}`,
        cost: '0.01',
      }));
      for (let run = 0; run < 50; run += 1) {
        await seeded(id, steps);
      }

      const started = Date.now();
      const response = await stats(id, '?runs=50');
      expect(Date.now() - started).toBeLessThan(2_000);
      expect(response.body.runs).toBe(50);
      expect(response.body.steps).toHaveLength(30);
      const plan = await db().execute<{ 'QUERY PLAN': string }>(sql`
        EXPLAIN SELECT id FROM workflow_runs
        WHERE workflow_id = ${id} AND origin = 'native' AND finished_at IS NOT NULL
        ORDER BY finished_at DESC LIMIT 50`);
      expect(plan.rows.map((row) => row['QUERY PLAN']).join('\n')).toContain(
        'workflow_runs_stats_idx',
      );
    });

    it('keeps a step renamed between versions under each name, never summed — S-51', async () => {
      const id = await created();
      await seeded(id, [{ step: 'a' }]);
      await seeded(id, [{ step: 'renamed' }]);

      const names = (await stats(id)).body.steps.map((step: { step: string }) => step.step);
      expect(names).toEqual(['a', 'renamed']);
    });

    it('splits a step by the agent each run opened with, the old ones as unknown — S-135', async () => {
      const id = await created();
      const opus = { engine: 'claude', model: 'opus', effort: 'high' };
      const sonnet = { engine: 'claude', model: 'sonnet', effort: null };
      await seeded(id, [{ step: 'a', cost: '0.5', agent: opus }]);
      await seeded(id, [{ step: 'a', cost: '0.1', agent: sonnet }]);
      await seeded(id, [{ step: 'a', cost: '0.3', agent: null }]);

      const [a] = (await stats(id)).body.steps;
      expect(a.numbers.runs).toBe(3);
      expect(
        a.agents.map(
          (agent: { model: string | null; numbers: { runs: number; avgCost: string } }) => [
            agent.model,
            agent.numbers.runs,
            agent.numbers.avgCost,
          ],
        ),
      ).toEqual([
        [null, 1, '0.300000000'],
        ['opus', 1, '0.500000000'],
        ['sonnet', 1, '0.100000000'],
      ]);
    });

    it('counts only the active version, or one trigger, and refuses what it does not know — S-147', async () => {
      const id = await created();
      await http()
        .put(`/workflows/${id}`)
        .set({ ...as(token), 'if-match': '1' })
        .send({ yaml: FLOW.replace('message: a }', 'message: a2 }') })
        .expect(200);
      await seeded(id, [{ step: 'a' }], { version: 1, trigger: 'manual' });
      await seeded(id, [{ step: 'a' }], { version: 2, trigger: 'schedule' });
      await seeded(id, [{ step: 'a' }], { version: 2, trigger: 'schedule' });

      expect((await stats(id, '?version=active')).body).toEqual({
        runs: 0,
        costUnit: 'usd',
        steps: [],
      });
      const detail = await http().get(`/workflows/${id}`).set(as(token)).expect(200);
      await http()
        .post(`/workflows/${id}/activation`)
        .set(as(token))
        .send({ version: 2, contentHash: detail.body.latest.head.contentHash })
        .expect(200);
      expect((await stats(id, '?version=active')).body.runs).toBe(2);
      expect((await stats(id, '?trigger=schedule')).body.runs).toBe(2);
      expect((await stats(id, '?trigger=manual')).body.runs).toBe(1);
      expect((await stats(id, '?version=all&trigger=all')).body.runs).toBe(3);
      expect((await stats(id, '?trigger=moon')).status).toBe(400);
      expect((await stats(id, '?version=latest')).status).toBe(400);
    });
  });

  describe('GET /workflows/:id/activations — B-08', () => {
    async function activate(id: string, version: number): Promise<request.Response> {
      const detail = await http()
        .get(`/workflows/${id}/versions/${String(version)}`)
        .set(as(token))
        .expect(200);
      return http()
        .post(`/workflows/${id}/activation`)
        .set(as(token))
        .send({ version, contentHash: detail.body.head.contentHash });
    }

    async function saved(id: string, number: number): Promise<void> {
      await http()
        .put(`/workflows/${id}`)
        .set({ ...as(token), 'if-match': String(number - 1) })
        .send({ yaml: FLOW.replace('message: a }', `message: a${String(number)} }`) })
        .expect(200);
    }

    const history = async (id: string) =>
      (await http().get(`/workflows/${id}/activations`).set(as(token)).expect(200)).body;

    it('writes a line on activating and closes it on deactivating — S-52, S-148', async () => {
      const id = await created();
      await saved(id, 2);
      await saved(id, 3);
      await activate(id, 3).then((response) => expect(response.status).toBe(200));
      expect((await history(id)).activations).toEqual([
        expect.objectContaining({ version: 3, deactivatedAt: null }),
      ]);
      await http().delete(`/workflows/${id}/activation`).set(as(token)).expect(204);
      await activate(id, 3);

      const read = await history(id);
      expect(read.activations.map((each: { version: number }) => each.version)).toEqual([3, 3]);
      expect(read.activations[1]).toMatchObject({ reason: 'deactivated' });
      expect(read.activations[1].deactivatedAt).not.toBeNull();
      expect(read.activations[0].deactivatedAt).toBeNull();
      expect(read.active).toBe(3);
    });

    it('closes the line of v3 and opens v4, and says the previous of v4 is v3 — S-53, S-54', async () => {
      const id = await created();
      await saved(id, 2);
      await saved(id, 3);
      await saved(id, 4);
      await activate(id, 3);
      await activate(id, 4);

      const read = await history(id);
      expect(read.activations).toEqual([
        expect.objectContaining({ version: 4, deactivatedAt: null }),
        expect.objectContaining({ version: 3, reason: 'replaced' }),
      ]);
      expect(read).toMatchObject({ active: 4, previous: 3 });
    });

    it('has no previous with one activation only, nor with nothing on — S-55', async () => {
      const id = await created();
      expect(await history(id)).toEqual({ activations: [], active: null, previous: null });
      await activate(id, 1);
      expect(await history(id)).toMatchObject({ active: 1, previous: null });
    });

    it('goes back by the activation of always: a wrong hash is the 409 of today — S-56', async () => {
      const id = await created();
      await saved(id, 2);
      await activate(id, 1);
      await activate(id, 2);
      const stale = await http()
        .post(`/workflows/${id}/activation`)
        .set(as(token))
        .send({ version: 1, contentHash: 'sha256:wrong' })
        .expect(409);
      expect(stale.body.error.code).toBe('WORKFLOW_ACTIVATION_STALE');

      await activate(id, 1).then((response) => expect(response.status).toBe(200));
      expect(await history(id)).toMatchObject({ active: 1, previous: 2 });
    });

    it('leaves one line open when two tabs activate two versions at once — S-58', async () => {
      const id = await created();
      await saved(id, 2);
      await saved(id, 3);
      await Promise.all([activate(id, 2), activate(id, 3)]);

      const open = (await history(id)).activations.filter(
        (each: { deactivatedAt: string | null }) => each.deactivatedAt === null,
      );
      expect(open).toHaveLength(1);
    });

    it('writes nothing new on activating the version that is on — S-59', async () => {
      const id = await created();
      await activate(id, 1);
      await activate(id, 1);

      expect((await history(id)).activations).toHaveLength(1);
    });

    it('logs the activation with the workflow and the versions, never the text — S-60', async () => {
      const id = await created();
      harness.log.lines.length = 0;
      await activate(id, 1);
      await history(id);

      const written = JSON.stringify(harness.log.lines);
      expect(written).toContain(id);
      expect(written).not.toContain('message: a');
    });

    it('answers another person 404', async () => {
      const id = await created();
      const theirs = await http().get(`/workflows/${id}/activations`).set(as(other)).expect(404);
      expect(theirs.body.error.code).toBe('WORKFLOW_NOT_FOUND');
    });
  });
});
