import { describe, expect, it } from 'vitest';

import {
  WorkflowInputsInvalidError,
  WorkflowRunNotFoundError,
  WorkflowRunStateConflictError,
} from '@domain/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { actionsHarness, sessionStart, steps } from '../../../support/workflow/actions-harness';

const TWO = `${sessionStart('first')}  second: { action: notify, message: m }\n`;
const caller = (runId: string, from: 'web' | 'mobile' = 'web') => ({
  runId,
  userId: WORKFLOW_OWNER,
  from,
});

describe('the controls of a run — plan 32, B-29', () => {
  it('pauses at the end of the turn, and resumes from there — S-146', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));

    const paused = await h.controls.apply(caller(runId), 'pause');
    expect(paused.applied).toBe(true);
    expect(paused.run.status).toBe('waiting');
    expect(paused.run.position?.['hold']).toEqual({ kind: 'pause', by: 'person' });

    await h.turn(runId, 'S1');
    let run = await h.read(runId);
    expect(run.status).toBe('paused');
    expect(run.steps.map((entry) => entry.step)).toEqual(['first']);
    expect(h.notifier.messages).toEqual([]);

    const resumed = await h.controls.apply(caller(runId, 'mobile'), 'resume');
    expect(resumed.run.status).toBe('running');
    await h.executor.advance(runId);
    run = await h.read(runId);
    expect(run.status).toBe('succeeded');
    expect(run.remediations.map((entry) => [entry.action, entry.from])).toEqual([
      ['pause', 'web'],
      ['resume', 'mobile'],
    ]);
    expect(h.trail.map((entry) => [entry.kind, entry.details['control']])).toEqual([
      ['workflow.controlled', 'pause'],
      ['workflow.controlled', 'resume'],
    ]);
  });

  it('lets go of a pause asked while the turn still runs', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));
    await h.controls.apply(caller(runId), 'pause');
    const undone = await h.controls.apply(caller(runId), 'resume');

    expect(undone.applied).toBe(true);
    expect(undone.run.position?.['hold']).toBeUndefined();
    await h.turn(runId, 'S1');
    expect((await h.read(runId)).status).toBe('succeeded');
  });

  it('stops at the end of the turn, and continue takes it up at the step after — S-147', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));
    await h.controls.apply(caller(runId), 'stop');
    await h.turn(runId, 'S1');
    let run = await h.read(runId);

    expect(run.status).toBe('stopped');
    expect(run.finishedAt).not.toBeNull();
    expect(run.position?.['step']).toBe('second');

    const continued = await h.controls.apply(caller(runId), 'continue');
    expect(continued.run.status).toBe('running');
    await h.executor.advance(runId);
    run = await h.read(runId);
    expect(run.status).toBe('succeeded');
    expect(run.steps.map((entry) => entry.step)).toEqual(['first', 'second']);
  });

  it('aborts at once: the session interrupted, the step cancelled, the run stopped — S-148', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO, 'limits: { maxSessions: 2 }'));
    const aborted = await h.controls.apply(caller(runId), 'abort');

    expect(aborted.run.status).toBe('stopped');
    expect(aborted.run.steps[0]?.status).toBe('cancelled');
    expect(aborted.run.wait).toBeNull();
    expect(h.sessions.interrupted).toEqual(['S1']);

    expect(await h.turn(runId, 'S1')).toBe(false);

    const again = await h.controls.apply(caller(runId), 'continue');
    await h.executor.advance(runId);
    expect(again.applied).toBe(true);
    const timeline = (await h.read(runId)).steps;
    expect(
      timeline.map((entry) => [entry.step, entry.status, entry.error?.['kind'] ?? null]),
    ).toEqual([
      ['first', 'cancelled', null],
      ['first', 'waiting', null],
    ]);
  });

  it('puts guidance into the session in course, and keeps it on the step — S-149', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));
    const guided = await h.controls.guide(caller(runId), 'use WebP');

    expect(h.sessions.prompts.at(-1)).toEqual({ sessionId: 'S1', text: 'use WebP' });
    expect(guided.run.steps[0]?.guidance).toBe('use WebP');
    expect(h.trail.at(-1)?.details).not.toHaveProperty('text');

    h.sessions.live.delete('S1');
    await expect(h.controls.guide(caller(runId), 'again')).rejects.toBeInstanceOf(
      WorkflowRunStateConflictError,
    );
  });

  it('ends coherent with pause and stop at once, each told what came of it — S-150', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));
    const [pause, stop] = await Promise.allSettled([
      h.controls.apply(caller(runId), 'pause'),
      h.controls.apply(caller(runId, 'mobile'), 'stop'),
    ]);

    // One after the other, in the line of the run: the stop waits on top of the pause, and wins.
    expect([pause.status, stop.status]).toEqual(['fulfilled', 'fulfilled']);
    await h.turn(runId, 'S1');
    const run = await h.read(runId);
    expect(run.status).toBe('stopped');
    expect(run.remediations.map((entry) => entry.action)).toEqual(['pause', 'stop']);
  });

  it('changes nothing on the same control in the same state, and refuses what does not apply — S-151', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));
    await h.controls.apply(caller(runId), 'pause');
    const twice = await h.controls.apply(caller(runId), 'pause');

    expect(twice.applied).toBe(false);
    expect((await h.read(runId)).remediations).toHaveLength(1);
    expect((await h.controls.apply(caller(runId), 'continue')).applied).toBe(false);

    await h.controls.apply(caller(runId), 'resume');
    await h.turn(runId, 'S1');
    expect((await h.read(runId)).status).toBe('succeeded');
    for (const control of ['resume', 'pause', 'stop', 'abort', 'continue'] as const) {
      await expect(h.controls.apply(caller(runId), control)).rejects.toBeInstanceOf(
        WorkflowRunStateConflictError,
      );
    }
  });

  it('stops at once what is not in course, and refuses somebody else’s run', async () => {
    const h = actionsHarness();
    h.notifier.failing = true;
    const failed = await h.run(steps('  tell: { action: notify, message: m }\n'));
    expect((await h.controls.apply(caller(failed), 'stop')).run.status).toBe('stopped');
    expect((await h.controls.apply(caller(failed), 'stop')).applied).toBe(false);
    expect((await h.controls.apply(caller(failed), 'abort')).applied).toBe(false);

    await expect(
      h.controls.apply({ runId: failed, userId: 'auth|other', from: 'web' }, 'stop'),
    ).rejects.toBeInstanceOf(WorkflowRunNotFoundError);
  });

  it('gives a run new limits within the ceiling, and refuses past it — S-152', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(TWO));
    const raised = await h.controls.setLimits(caller(runId), {
      maxCostUsd: 9,
      timeout: '2h',
      maxSessions: 3,
    });

    expect(raised.run.limits).toMatchObject({
      maxCostUsd: '9.00',
      timeoutMs: 7_200_000,
      maxSessions: 3,
    });
    await expect(
      h.controls.setLimits(caller(runId), { maxSessions: 10_000 }),
    ).rejects.toBeInstanceOf(WorkflowInputsInvalidError);
    await expect(h.controls.setLimits(caller(runId), { timeout: 'never' })).rejects.toBeInstanceOf(
      WorkflowInputsInvalidError,
    );

    await h.controls.apply(caller(runId), 'abort');
    await expect(h.controls.setLimits(caller(runId), { maxSessions: 2 })).rejects.toBeInstanceOf(
      WorkflowRunStateConflictError,
    );
  });

  it('the global switch pauses every run of the owner, and lets go only of those — S-153', async () => {
    const h = actionsHarness();
    const one = await h.run(steps(TWO));
    const two = await h.run(steps(TWO));
    await h.controls.apply(caller(two), 'pause');
    await h.turn(two, 'S2');

    expect(await h.controls.pauseAll(WORKFLOW_OWNER)).toBe(1);
    await h.turn(one, 'S1');
    expect((await h.read(one)).position?.['hold']).toEqual({ kind: 'pause', by: 'switch' });
    expect((await h.read(one)).status).toBe('paused');

    expect(await h.controls.resumeAll(WORKFLOW_OWNER)).toBe(1);
    await h.executor.advance(one);
    expect((await h.read(one)).status).toBe('succeeded');
    expect((await h.read(two)).status).toBe('paused');
  });

  it('the global switch, turned on and off, reaches the runs through the definitions', async () => {
    const h = actionsHarness();
    const definitions = new (
      h.definitions.constructor as new (...args: unknown[]) => typeof h.definitions
    )(
      h.workflows,
      (h.definitions as unknown as { validator: unknown }).validator,
      h.ids,
      h.clock,
      null,
      null,
      null,
      h.controls,
    );
    const runId = await h.run(steps(TWO));
    await definitions.setPaused(WORKFLOW_OWNER, true);
    await h.turn(runId, 'S1');
    expect((await h.read(runId)).status).toBe('paused');

    await definitions.setPaused(WORKFLOW_OWNER, false);
    await h.executor.advance(runId);
    expect((await h.read(runId)).status).toBe('succeeded');
  });
});
