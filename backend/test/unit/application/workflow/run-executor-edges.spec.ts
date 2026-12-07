import { describe, expect, it } from 'vitest';

import type { ActionOutcome, RunTransition, StoredRun } from '@application/workflow';
import { runErrorOf } from '@domain/workflow';
import { engineHarness, settle } from '../../../support/workflow/engine-harness';

function flow(steps: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: Bordas\ntrigger: { on: manual }\n${head}\nsteps:\n${steps}\n`;
}

const ONE = '  a: { action: notify, message: m }';

const waitTurn: ActionOutcome = {
  kind: 'waiting',
  wait: { kind: 'turn', reference: 's1' },
  session: { id: 's1', conversation: null, title: null },
};

/** The run that [engine] is about to start, queued and not yet driven. */
async function queuedRun(engine: ReturnType<typeof engineHarness>, text = flow(ONE)) {
  const workflowId = await engine.active(text);
  return (await engine.manual.start(workflowId, 'auth|owner', {}, 'web')).runId as string;
}

describe('the executor at its edges — plan 32, B-19…B-21', () => {
  it('does nothing for a run, or a version, that is not there', async () => {
    const engine = engineHarness();
    await engine.executor.advance('nope');
    expect(await engine.executor.wake('nope', { kind: 'turn', reference: 's1', data: {} })).toBe(
      false,
    );
    await engine.executor.recordCost('nope', 's1', '1');

    const runId = await queuedRun(engine);
    engine.runs.put({ ...(await engine.read(runId)), versionId: 'gone' });
    await engine.executor.advance(runId);
    expect((await engine.read(runId)).status).toBe('queued');
  });

  it('lets go when another writer moved the run first — S-56', async () => {
    const engine = engineHarness();
    const runId = await queuedRun(engine);
    const transition = engine.runs.transition.bind(engine.runs);
    let lose = true;
    engine.runs.transition = (id: string, version: number, change: RunTransition) =>
      lose ? Promise.resolve(null) : transition(id, version, change);

    await engine.executor.advance(runId);
    expect((await engine.read(runId)).status).toBe('queued');

    lose = false;
    engine.actions.notify.on('a', () => waitTurn);
    await engine.executor.advance(runId);
    lose = true;
    await engine.executor.recordCost(runId, 's1', '0.5');
    expect((await engine.read(runId)).costAmount).toBe('0');
  });

  it('lets the step go when the claim of a session loses its write to another writer', async () => {
    const engine = engineHarness();
    const runId = await queuedRun(engine);
    engine.actions.notify.on('a', async (context) => {
      const run = await engine.read(context.run.id);
      engine.runs.put({ ...run, rowVersion: run.rowVersion + 1 });
      await context.claimSession();
      return { kind: 'succeeded', output: {} };
    });
    await engine.executor.advance(runId);

    expect(engine.events.acts.at(-1)?.outcome).toBe('failed');
    // The other writer owns the run now: what this executor would write is not written.
    expect((await engine.read(runId)).steps[0]?.status).toBe('running');
  });

  it('names what a handler threw when it is not an Error', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => {
      throw 'plain text';
    });
    const run = await engine.read(await engine.run(flow(ONE)));

    expect(runErrorOf(run.steps[0]?.error ?? null)?.params).toEqual({ cause: 'string' });
  });

  it('waits again when the handler that was woken asks to', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn);
    engine.actions.notify.resumeWith = (_context, fact) =>
      fact.data['done'] === true ? { kind: 'succeeded', output: {} } : waitTurn;
    const runId = await engine.run(flow(ONE));

    await engine.executor.wake(runId, { kind: 'turn', reference: 's1', data: {} });
    expect((await engine.read(runId)).status).toBe('waiting');
    await engine.executor.wake(runId, { kind: 'turn', reference: 's1', data: { done: true } });
    expect((await engine.read(runId)).status).toBe('succeeded');
  });

  it('says the session closed, when its close came without a reason', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn);
    const runId = await engine.run(flow(ONE));
    await engine.executor.wake(runId, { kind: 'close', reference: 's1', data: {} });

    expect(runErrorOf((await engine.read(runId)).steps[0]?.error ?? null)?.params).toEqual({
      cause: 'closed',
    });
  });

  it('does nothing for a running run with no position, and starts no queue for a run of no workflow', async () => {
    const engine = engineHarness();
    const runId = await queuedRun(engine);
    const run = (await engine.read(runId)) as StoredRun;
    engine.runs.put({ ...run, status: 'running', position: null });
    await engine.executor.advance(runId);
    expect((await engine.read(runId)).steps).toEqual([]);

    const orphan = engineHarness();
    const id = await queuedRun(orphan);
    orphan.runs.put({ ...(await orphan.read(id)), workflowId: null });
    await orphan.executor.advance(id);
    await settle();
    expect((await orphan.read(id)).status).toBe('succeeded');
  });
});
