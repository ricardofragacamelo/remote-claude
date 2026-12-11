import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { WorkflowWorkspaceBusyError } from '@domain/workflow';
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
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

/**
 * `workflow_runs` and what hangs on it, against a real PostgreSQL (plan 32, B-13): a transition is
 * one transaction, guarded by `row_version`, and the key of a trigger goes in with its run.
 */
describe('DrizzleWorkflowRunRepository', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let runs: DrizzleWorkflowRunRepository;
  let workflows: DrizzleWorkflowRepository;
  let workflowId: string;
  let versionId: string;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    runs = new DrizzleWorkflowRunRepository(aPersistenceContext(connection.db));
    workflows = new DrizzleWorkflowRepository(aPersistenceContext(connection.db));
    const workflow = await workflows.create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Avisar' },
      aVersion(),
    );
    workflowId = workflow.id;
    versionId = workflow.latest.id;
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  async function queued() {
    const run = aRun(workflowId, versionId);
    expect(await runs.create(run, null)).toBe('created');
    return run;
  }

  it('writes the state, the position, the cost and the new entry in one transition — S-53', async () => {
    const run = await queued();
    const after = await runs.transition(run.id, 1, {
      status: 'running',
      position: { step: 'tell', seq: 1, item: null, attempt: 1, since: WORKFLOW_NOW.toISOString() },
      costAmount: '0.25',
      sessions: 1,
      startedAt: WORKFLOW_NOW,
      steps: [
        aStep(1, {
          session: { id: 's1', conversation: { engine: 'claude', id: 'c1' }, title: 't' },
          cost: '0.25',
        }),
        aStep(2, {
          status: 'pending',
          session: { id: 's2', conversation: null, title: null, workspace: '/srv/app' },
        }),
      ],
      wait: { kind: 'decision', reference: 'd1', until: null },
      decision: { decisionId: 'd1', stepSeq: 1, step: 'tell', itemIndex: null },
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

    expect(after).toMatchObject({
      status: 'running',
      costAmount: '0.250000000',
      sessions: 1,
      rowVersion: 2,
      position: { step: 'tell' },
      wait: { kind: 'decision', reference: 'd1' },
      decisions: [{ decisionId: 'd1', stepSeq: 1 }],
      remediations: [{ action: 'pause', from: 'web' }],
      steps: [
        {
          seq: 1,
          status: 'running',
          session: { id: 's1', conversation: { engine: 'claude', id: 'c1' } },
          cost: '0.250000000',
        },
        { seq: 2, session: { id: 's2', workspace: '/srv/app' } },
      ],
    });
    expect(after?.steps[0]?.session?.workspace).toBeNull();
  });

  it('leaves the run where it was when the timeline is refused — S-54', async () => {
    const run = await queued();

    await expect(
      runs.transition(run.id, 1, { status: 'running', steps: [aStep(0)] }),
    ).rejects.toThrow();
    expect(await runs.read(run.id, null)).toMatchObject({
      status: 'queued',
      rowVersion: 1,
      steps: [],
    });
  });

  it('reads the timeline in the order of seq, with visits and attempts, settling an entry in place — S-55', async () => {
    const run = await queued();
    await runs.transition(run.id, 1, {
      status: 'running',
      steps: [aStep(2, { step: 'b' }), aStep(1, { step: 'a' })],
    });
    const after = await runs.transition(run.id, 2, {
      steps: [
        aStep(1, { step: 'a', status: 'succeeded', finishedAt: WORKFLOW_NOW }),
        aStep(3, { step: 'a', visit: 2, attempt: 2, item: { index: 0, value: 'lote' } }),
      ],
      wait: null,
    });

    expect(
      after?.steps.map((step) => [step.seq, step.step, step.status, step.visit, step.attempt]),
    ).toEqual([
      [1, 'a', 'succeeded', 1, 1],
      [2, 'b', 'running', 1, 1],
      [3, 'a', 'running', 2, 2],
    ]);
    expect(after?.steps[2]?.item).toEqual({ index: 0, value: 'lote' });
    expect(after?.wait).toBeNull();
  });

  it('writes the batches of a run, moves one in place, and reads them back in order — plan 34, S-18', async () => {
    const run = await queued();
    const batch = (index: number, status: 'pending' | 'running' | 'fixing' | 'done') => ({
      loop: 'each',
      loopSeq: 1,
      index,
      label: index === 1 ? null : `lote ${String(index)}`,
      labelOrigin: index === 1 ? ('agent' as const) : ('user' as const),
      value: index === 1 ? null : { id: index },
      status,
      attempts: status === 'fixing' ? 1 : 0,
      visits: 1,
      startedAt: status === 'pending' ? null : WORKFLOW_NOW,
      finishedAt: status === 'done' ? WORKFLOW_NOW : null,
      handoff: null,
      verification: null,
      commit: null,
    });
    await runs.transition(run.id, 1, {
      status: 'running',
      steps: [aStep(1, { step: 'each', action: 'foreach' })],
      items: [batch(1, 'pending'), batch(0, 'running')],
    });
    const handoff = {
      status: 'done' as const,
      summary: 'feito',
      filesChanged: ['a'],
      decisionsTaken: [],
      remaining: [],
      openIssues: [],
      needsDecision: [],
    };
    await runs.transition(run.id, 2, {
      items: [
        { ...batch(0, 'done'), handoff, verification: { passed: true }, commit: { sha: 'c1' } },
        batch(1, 'fixing'),
      ],
    });

    // Read from the database, as after a restart: the batch in `fixing` is still in `fixing`.
    const read = await runs.read(run.id, null);

    expect(read?.items.map((item) => [item.index, item.status, item.attempts])).toEqual([
      [0, 'done', 0],
      [1, 'fixing', 1],
    ]);
    expect(read?.items[0]).toMatchObject({
      label: 'lote 0',
      labelOrigin: 'user',
      value: { id: 0 },
      handoff,
      verification: { passed: true },
      commit: { sha: 'c1' },
      finishedAt: WORKFLOW_NOW,
    });
    expect(read?.items[1]).toMatchObject({ label: null, labelOrigin: 'agent', value: null });
  });

  it('refuses a batch in a state that does not exist, and writes nothing of the transition — plan 34', async () => {
    const run = await queued();

    await expect(
      runs.transition(run.id, 1, {
        status: 'running',
        items: [
          {
            loop: 'each',
            loopSeq: 1,
            index: 0,
            label: 'x',
            labelOrigin: 'user',
            value: 'x',
            status: 'lost' as never,
            attempts: 0,
            visits: 0,
            startedAt: null,
            finishedAt: null,
            handoff: null,
            verification: null,
            commit: null,
          },
        ],
      }),
    ).rejects.toThrow();
    expect((await runs.read(run.id, null))?.status).toBe('queued');
  });

  it('lets one of two transitions from the same version pass, and refuses the other — S-56', async () => {
    const run = await queued();
    const [first, second] = await Promise.all([
      runs.transition(run.id, 1, { status: 'running' }),
      runs.transition(run.id, 1, { status: 'paused' }),
    ]);

    expect([first, second].filter((outcome) => outcome !== null)).toHaveLength(1);
    expect((await runs.read(run.id, null))?.rowVersion).toBe(2);
  });

  it('refuses the same key twice, with no second run — S-57', async () => {
    const one = aRun(workflowId, versionId);
    const two = aRun(workflowId, versionId);

    expect(await runs.create(one, { workflowId, eventId: 'evt-1' })).toBe('created');
    expect(await runs.create(two, { workflowId, eventId: 'evt-1' })).toBe('duplicate');
    expect(await runs.read(two.id, null)).toBeNull();
    await expect(runs.create(one, null)).resolves.toBe('duplicate');
  });

  it('reads only the owner’s, and pages the list newest first, by workflow and state', async () => {
    const run = await queued();
    expect(await runs.read(run.id, WORKFLOW_STRANGER)).toBeNull();
    expect(await runs.read(run.id, WORKFLOW_OWNER)).not.toBeNull();

    const later = aRun(workflowId, versionId, {
      createdAt: new Date(WORKFLOW_NOW.getTime() + 60_000),
    });
    await runs.create(later, null);
    const first = await runs.list({ userId: WORKFLOW_OWNER, workflowId, cursor: null, limit: 1 });
    expect(first.items.map((item) => item.id)).toEqual([later.id]);
    expect(first.nextCursor).not.toBeNull();
    const second = await runs.list({
      userId: WORKFLOW_OWNER,
      workflowId,
      cursor: first.nextCursor,
      limit: 100,
    });
    expect(second.items.some((item) => item.id === later.id)).toBe(false);
    expect(second.nextCursor).toBeNull();
    expect(
      (await runs.list({ userId: WORKFLOW_OWNER, status: 'interrupted', cursor: null, limit: 10 }))
        .items,
    ).toEqual([]);
    expect((await runs.list({ userId: WORKFLOW_STRANGER, cursor: null, limit: 10 })).items).toEqual(
      [],
    );
  });

  it('counts the runs of the last hour and the ones still in the engine’s hands — S-83, S-81', async () => {
    const workflow = await new DrizzleWorkflowRepository(aPersistenceContext(connection.db)).create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Contar' },
      aVersion(),
    );
    const old = aRun(workflow.id, workflow.latest.id, {
      createdAt: new Date(WORKFLOW_NOW.getTime() - 7_200_000),
    });
    const recent = aRun(workflow.id, workflow.latest.id);
    await runs.create(old, null);
    await runs.create(recent, null);
    await runs.transition(old.id, 1, { status: 'succeeded' });

    expect(
      await runs.countCreatedSince(workflow.id, new Date(WORKFLOW_NOW.getTime() - 3_600_000)),
    ).toBe(1);
    expect(await runs.activeCount(workflow.id)).toBe(1);
  });

  it('says what a queue waits on, which run waited longest, and every run still in the engine’s hands — B-19, B-22', async () => {
    const workflow = await new DrizzleWorkflowRepository(aPersistenceContext(connection.db)).create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Fila' },
      aVersion(),
    );
    const first = aRun(workflow.id, workflow.latest.id, {
      createdAt: new Date(WORKFLOW_NOW.getTime() - 2_000),
    });
    const second = aRun(workflow.id, workflow.latest.id, {
      createdAt: new Date(WORKFLOW_NOW.getTime() - 1_000),
    });
    await runs.create(first, null);
    await runs.create(second, null);

    expect(await runs.startedCount(workflow.id)).toBe(0);
    expect(await runs.oldestQueued(workflow.id)).toBe(first.id);
    await runs.transition(first.id, 1, { status: 'running' });
    expect(await runs.startedCount(workflow.id)).toBe(1);
    expect(await runs.oldestQueued(workflow.id)).toBe(second.id);
    await runs.transition(second.id, 1, { status: 'stopped' });
    expect(await runs.oldestQueued(workflow.id)).toBeNull();

    const active = (await runs.activeRuns()).map((run) => run.id);
    expect(active).toContain(first.id);
    expect(active).not.toContain(second.id);
  });

  it('writes the limits a remediation raised — S-113', async () => {
    const run = await queued();
    const after = await runs.transition(run.id, 1, { limits: { maxDepth: 3, maxSessions: 4 } });

    expect(after?.limits).toEqual({ maxDepth: 3, maxSessions: 4 });
  });

  it('finds the runs waiting for a slot, oldest first, and no other — S-132', async () => {
    const slot = await queued();
    const decision = await queued();
    const gone = await queued();
    await runs.transition(slot.id, 1, {
      status: 'waiting',
      wait: { kind: 'capacity', reference: null, until: null },
    });
    await runs.transition(decision.id, 1, {
      status: 'waiting',
      wait: { kind: 'decision', reference: 'd-1', until: null },
    });
    await runs.transition(gone.id, 1, {
      status: 'waiting',
      wait: { kind: 'capacity', reference: null, until: null },
    });
    await runs.transition(gone.id, 2, { status: 'stopped' });

    expect(await runs.waitingFor('capacity')).toEqual([slot.id]);
    expect(await runs.waitingFor('decision')).toEqual([decision.id]);
    expect(await runs.waitingFor('time')).toEqual([]);
  });

  it('holds a folder for one unfinished run of work, and lets it go when it ends — plan 34, S-117, S-119', async () => {
    const folder = `/srv/work-${anId()}`;
    const first = { ...aRun(workflowId, versionId), workFolder: folder };
    const second = { ...aRun(workflowId, versionId), workFolder: folder };
    expect(await runs.create(first, null)).toBe('created');
    expect(await runs.create(second, null)).toBe('busy');
    expect(await runs.holderOf(folder)).toBe(first.id);

    const git = { repository: true, origin: folder, folder, branch: 'workflow/x', worktree: false };
    const working = await runs.transition(first.id, 1, { status: 'running', git });
    expect(working?.git).toEqual(git);
    expect(working?.workFolder).toBe(folder);
    await runs.transition(first.id, 2, { status: 'failed', finishedAt: WORKFLOW_NOW });
    expect(await runs.holderOf(folder)).toBeNull();
    expect(await runs.create(second, null)).toBe('created');

    // Taken up again while the second holds it: refused, the run as it was (S-117).
    await expect(
      runs.transition(first.id, 3, { status: 'running', finishedAt: null }),
    ).rejects.toThrow(WorkflowWorkspaceBusyError);
    expect((await runs.read(first.id, null))?.status).toBe('failed');
  });

  it('says what the last finished runs cost, and how many batches each had — plan 34, S-124', async () => {
    const created = await workflows.create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Custo' },
      aVersion(),
    );
    const id = created.id;
    const latest = created.latest.id;
    expect(await runs.recentCosts(id, 10)).toEqual([]);
    const ended = { ...aRun(id, latest) };
    await runs.create(ended, null);
    await runs.transition(ended.id, 1, {
      status: 'succeeded',
      costAmount: '1.5',
      finishedAt: WORKFLOW_NOW,
      steps: [aStep(1, { step: 'each', action: 'foreach' })],
      items: [0, 1, 2].map((index) => ({
        loop: 'each',
        loopSeq: 1,
        index,
        label: null,
        labelOrigin: 'user' as const,
        value: index,
        status: 'done' as const,
        attempts: 0,
        visits: 1,
        startedAt: WORKFLOW_NOW,
        finishedAt: WORKFLOW_NOW,
        handoff: null,
        verification: null,
        commit: null,
      })),
    });
    await runs.create(aRun(id, latest), null);

    expect(await runs.recentCosts(id, 10)).toEqual([{ cost: '1.500000000', batches: 3 }]);
  });

  it('says which run a trigger key started — plan 34, S-173', async () => {
    const run = aRun(workflowId, versionId);
    const key = { workflowId, eventId: `template:${anId()}` };
    await runs.create(run, key);

    expect(await runs.runOfKey(key)).toBe(run.id);
    expect(await runs.runOfKey({ workflowId, eventId: 'none' })).toBeNull();
  });

  it('answers null for a run that does not exist', async () => {
    expect(await runs.transition('nope', 1, { status: 'running' })).toBeNull();
  });
});
