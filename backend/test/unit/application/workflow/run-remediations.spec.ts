import { describe, expect, it } from 'vitest';

import type { ActionOutcome, StoredRun } from '@application/workflow';
import {
  runErrorOf,
  WorkflowInputsInvalidError,
  WorkflowRemediationStaleError,
  WorkflowRunNotFoundError,
} from '@domain/workflow';
import { CEILINGS } from '../../../support/workflow/workflows';
import { engineHarness, settle } from '../../../support/workflow/engine-harness';

function flow(steps: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: Fluxo\ntrigger: { on: manual }\n${head}\nsteps:\n${steps}\n`;
}

const ONE = '  a: { action: notify, message: m }\n  b: { action: notify, message: n }';

const waitTurn = (reference = 's1'): ActionOutcome => ({
  kind: 'waiting',
  wait: { kind: 'turn', reference },
  session: { id: reference, conversation: { engine: 'claude', id: `c-${reference}` }, title: null },
});

const failed: ActionOutcome = { kind: 'failed', error: { kind: 'sessionFailed' } };

/** The seq of the open error of [run]. */
function openSeq(run: StoredRun): number {
  return run.steps.find((entry) => runErrorOf(entry.error)?.open === true)?.seq ?? 0;
}

describe('the remediations of a run — plan 32, B-23', () => {
  it('retries the step that failed, the same, in the same record — S-112', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', (_context, call) =>
      call === 1 ? failed : { kind: 'succeeded', output: {} },
    );
    const runId = await engine.run(flow(ONE));
    const before = await engine.read(runId);

    const outcome = await engine.remediations.apply({
      runId,
      userId: 'auth|owner',
      error: openSeq(before),
      action: 'retry',
      from: 'web',
    });
    expect(outcome.applied).toBe(true);
    expect(outcome.run.status).toBe('running');
    await settle();
    const run = await engine.read(runId);

    expect(run.id).toBe(before.id);
    expect(run.status).toBe('succeeded');
    expect(
      run.steps.map((entry) => [entry.step, entry.attempt, entry.visit, entry.status]),
    ).toEqual([
      ['a', 1, 1, 'failed'],
      ['a', 2, 1, 'succeeded'],
      ['b', 1, 1, 'succeeded'],
    ]);
    expect(runErrorOf(run.steps[0]?.error ?? null)?.open).toBe(false);
    expect(run.remediations).toMatchObject([
      { errorSeq: 1, action: 'retry', by: 'auth|owner', from: 'web', outcome: 'applied' },
    ]);
    expect(engine.trail).toMatchObject([
      {
        kind: 'workflow.remediated',
        subjectId: runId,
        details: { action: 'retry', error: 'sessionFailed' },
      },
    ]);
  });

  it('refuses a raised limit above the installation, and goes on from where it stopped within it — S-113', async () => {
    const engine = engineHarness({ ceilings: { ...CEILINGS, maxCostUsd: 5 } });
    engine.actions.notify.on('a', (_context, call) =>
      call === 1 ? waitTurn() : { kind: 'succeeded', output: {} },
    );
    const runId = await engine.run(flow(ONE, 'limits: { maxCostUsd: 1 }'));
    await engine.executor.recordCost(runId, 's1', '1.5');
    const seq = openSeq(await engine.read(runId));
    const raise = (value: number | string | undefined) =>
      engine.remediations.apply({
        runId,
        userId: 'auth|owner',
        error: seq,
        action: 'raiseLimitAndContinue',
        ...(value === undefined ? {} : { value }),
        from: 'web',
      });

    await expect(raise(9)).rejects.toThrow(WorkflowInputsInvalidError);
    await expect(raise(1)).rejects.toThrow(WorkflowInputsInvalidError);
    await expect(raise(undefined)).rejects.toThrow(WorkflowInputsInvalidError);
    await expect(raise('nada')).rejects.toThrow(WorkflowInputsInvalidError);
    expect((await engine.read(runId)).status).toBe('failed');

    await raise('3');
    await settle();
    const run = await engine.read(runId);
    expect(run.limits['maxCostUsd']).toBe('3.00');
    expect(run.status).toBe('succeeded');
    expect(run.steps.filter((entry) => entry.step === 'a').map((entry) => entry.attempt)).toEqual([
      1, 2,
    ]);
  });

  it('raises a timeout by a duration, and the visits of a step by a number', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow(ONE, 'limits: { timeout: 1m }'));
    await engine.scheduler.advance(60_000);
    await engine.remediations.apply({
      runId,
      userId: 'auth|owner',
      error: openSeq(await engine.read(runId)),
      action: 'raiseLimitAndContinue',
      value: '2h',
      from: 'mobile',
    });
    await settle();
    expect((await engine.read(runId)).limits['timeoutMs']).toBe(7_200_000);

    const visits = engineHarness();
    const looped = await visits.run(
      flow('  a: { action: notify, message: m, maxVisits: 2, next: [{ goto: a }] }'),
    );
    await visits.remediations.apply({
      runId: looped,
      userId: 'auth|owner',
      error: openSeq(await visits.read(looped)),
      action: 'raiseLimitAndContinue',
      value: 4,
      from: 'web',
    });
    await settle();
    const run = await visits.read(looped);
    expect(run.limits['visits']).toEqual({ a: 4 });
    expect(visits.actions.notify.count('a')).toBe(4);
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({ params: { max: 4 } });
  });

  it('reopens the conversation of the session that fell, instead of opening another — S-114', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', (context, call) =>
      call === 1
        ? waitTurn()
        : { kind: 'succeeded', output: { resumed: context.resume?.id ?? null } },
    );
    const runId = await engine.run(flow(ONE));
    await engine.executor.wake(runId, {
      kind: 'close',
      reference: 's1',
      data: { reason: 'crashed' },
    });
    await engine.remediations.apply({
      runId,
      userId: 'auth|owner',
      error: 1,
      action: 'resumeConversation',
      from: 'web',
    });
    await settle();
    const run = await engine.read(runId);

    expect(engine.actions.notify.starts[1]?.resume).toEqual({
      id: 's1',
      conversation: { engine: 'claude', id: 'c-s1' },
      title: null,
    });
    expect(run.steps[1]?.output).toEqual({ resumed: 's1' });
    expect(run.status).toBe('succeeded');
  });

  it('closes as stopped, keeping what was done — S-115', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('b', () => failed);
    const runId = await engine.run(flow(ONE, 'notifyOn: [runStopped]'));
    const outcome = await engine.remediations.apply({
      runId,
      userId: 'auth|owner',
      error: 2,
      action: 'stop',
      from: 'web',
    });

    expect(outcome.run.status).toBe('stopped');
    expect(outcome.run.steps.map((entry) => entry.status)).toEqual(['succeeded', 'failed']);
    expect(engine.events.notices.map((notice) => notice.kind)).toEqual(['runStopped']);
    expect(engine.events.ended).toHaveLength(1); // failed ended it; stopping it says no second end
  });

  it('answers 409 with who remedied it, for a verb not offered or an error already closed — S-116', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => failed);
    const runId = await engine.run(flow(ONE));
    const ask = (action: string, userId = 'auth|owner') =>
      engine.remediations.apply({ runId, userId, error: 1, action, from: 'web' });

    await expect(ask('raiseLimitAndContinue')).rejects.toThrow(WorkflowRemediationStaleError);
    await ask('stop');
    const stale = await ask('retry').catch((error: unknown) => error);
    expect(stale).toBeInstanceOf(WorkflowRemediationStaleError);
    expect((stale as WorkflowRemediationStaleError).remediedBy).toBe('auth|owner');
    // Who, from where, when and with what — what the other screen says (plan 34, S-191).
    expect((stale as WorkflowRemediationStaleError).params).toMatchObject({
      by: 'auth|owner',
      from: 'web',
      action: 'stop',
      at: expect.any(String),
    });
    await expect(ask('stop', 'auth|other')).rejects.toThrow(WorkflowRunNotFoundError);
    await expect(
      engine.remediations.apply({
        runId,
        userId: 'auth|owner',
        error: 99,
        action: 'stop',
        from: 'web',
      }),
    ).rejects.toThrow(WorkflowRemediationStaleError);
  });

  it('lets one of two screens applying at the same instant win — S-117', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => failed);
    const runId = await engine.run(flow(ONE));
    const apply = () =>
      engine.remediations.apply({
        runId,
        userId: 'auth|owner',
        error: 1,
        action: 'stop',
        from: 'web',
      });

    const results = await Promise.allSettled([apply(), apply()]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await engine.read(runId)).remediations).toHaveLength(1);
  });

  it('continues in the version it began with, for a definition that changed', async () => {
    const engine = engineHarness();
    const runId = await engine.run(flow('  a: { action: wait, for: 1m }'));
    expect(runErrorOf((await engine.read(runId)).steps[0]?.error ?? null)?.remediations).toEqual([
      'resumeWithOldVersion',
      'stop',
    ]);
    const outcome = await engine.remediations.apply({
      runId,
      userId: 'auth|owner',
      error: 1,
      action: 'resumeWithOldVersion',
      from: 'web',
    });
    expect(outcome.run.status).toBe('running');
    expect(outcome.run.version).toBe(1);
  });
});

describe('the restart of the backend — plan 32, B-22', () => {
  it('keeps waiting a run that waits for what outlives the process, its deadline recalculated — S-107', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => ({
      kind: 'waiting',
      wait: { kind: 'decision', reference: 'd1' },
    }));
    const runId = await engine.run(flow('  a: { action: notify, message: m, timeout: 10m }'));
    await engine.scheduler.advance(4 * 60_000);

    const restarted = engineHarness();
    restarted.runs.put(await engine.read(runId));
    for (const entry of engine.workflows.entries.values()) {
      restarted.workflows.entries.set(entry.id, entry);
    }
    restarted.clock.set(engine.clock.now());
    const report = await restarted.recovery.recover();

    expect(report).toEqual({ resumed: 0, waiting: 1, interrupted: 0 });
    expect((await restarted.read(runId)).status).toBe('waiting');
    await restarted.scheduler.advance(6 * 60_000 - 1);
    expect((await restarted.read(runId)).status).toBe('waiting');
    await restarted.scheduler.advance(1);
    expect(runErrorOf((await restarted.read(runId)).steps[0]?.error ?? null)?.kind).toBe('timeout');
  });

  it('interrupts a run whose session died, offering resumeConversation, retry and stop — S-108', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow(ONE));

    const report = await engine.recovery.recover();
    const run = await engine.read(runId);

    expect(report).toEqual({ resumed: 0, waiting: 0, interrupted: 1 });
    expect(run.status).toBe('interrupted');
    expect(run.wait).toBeNull();
    expect(run.finishedAt).toBeNull();
    expect(runErrorOf(run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'interrupted',
      open: true,
      remediations: ['resumeConversation', 'retry', 'stop'],
    });
    expect(engine.sessions.interrupted).toEqual([]);
  });

  it('does not offer resumeConversation for an engine without resume — S-109', async () => {
    const engine = engineHarness();
    engine.sessions.resumable.clear();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow(ONE));
    await engine.recovery.recover();

    expect(runErrorOf((await engine.read(runId)).steps[0]?.error ?? null)?.remediations).toEqual([
      'retry',
      'stop',
    ]);
  });

  it('changes nothing when it recovers twice — S-110', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow(ONE));
    await engine.recovery.recover();
    const once = await engine.read(runId);
    const report = await engine.recovery.recover();

    expect(report).toEqual({ resumed: 0, waiting: 0, interrupted: 0 });
    expect(await engine.read(runId)).toEqual(once);
  });

  it('starts the runs still queued, and interrupts one caught between two steps', async () => {
    const engine = engineHarness();
    const workflowId = await engine.active(flow(ONE));
    const { runId } = await engine.manual.start(workflowId, 'auth|owner', {}, 'web');
    const report = await engine.recovery.recover();
    await settle();

    expect(report.resumed).toBe(1);
    expect((await engine.read(runId as string)).status).toBe('succeeded');

    const between = engineHarness();
    const other = await between.active(flow(ONE));
    const id = (await between.manual.start(other, 'auth|owner', {}, 'web')).runId as string;
    const run = (await between.read(id)) as StoredRun;
    between.runs.put({
      ...run,
      status: 'running',
      startedAt: between.clock.now(),
      position: {
        step: 'b',
        seq: 2,
        item: null,
        attempt: 1,
        since: between.clock.now().toISOString(),
      },
    });
    await between.recovery.recover();
    const interrupted = await between.read(id);
    expect(interrupted.status).toBe('interrupted');
    expect(interrupted.steps).toMatchObject([{ seq: 2, step: 'b', status: 'failed' }]);
  });
});
