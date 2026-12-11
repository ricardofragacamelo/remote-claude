import { describe, expect, it } from 'vitest';

import { ForeachAction, RepeatAction } from '@application/workflow';
import type { ActionContext, ActionOutcome, StoredRun } from '@application/workflow';
import { interpolate, runErrorOf } from '@domain/workflow';
import { engineHarness, settle } from '../../../support/workflow/engine-harness';

/** A workflow of [steps], run by hand, with [head] after its name. */
function flow(steps: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: Lotes\ntrigger: { on: manual }\n${head}\nsteps:\n${steps}\n`;
}

/** The engine with the loops of plan 34, the scripted `notify` standing for a batch session. */
function loops() {
  const engine = engineHarness();
  engine.registry.register(new ForeachAction(50));
  engine.registry.register(new RepeatAction());
  return engine;
}

/** A note of a batch, as a session's output carries it. */
function note(summary: string, remaining: string[] = []): ActionOutcome {
  return {
    kind: 'succeeded',
    output: {
      handoff: {
        status: 'done',
        summary,
        filesChanged: [],
        decisionsTaken: [],
        remaining,
        openIssues: [],
        needsDecision: [],
      },
      remaining,
    },
  };
}

function statuses(run: StoredRun): string[][] {
  return run.items.map((item) => [String(item.index), item.label ?? '-', item.status]);
}

const FOREACH = (items: string, extra = '') =>
  flow(
    `  each:\n    action: foreach\n    items: ${items}\n    as: batch\n${extra}    steps:\n      work: { action: notify, message: "{{ batch }}" }`,
  );

describe('foreach — plan 34, B-06', () => {
  it('runs four batches in order, one step each, and the loop keeps their results — S-21', async () => {
    const engine = loops();
    const runId = await engine.run(FOREACH('["fase 1", "fase 2", "fase 3", "fase 4"]'));
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(engine.actions.notify.count('work')).toBe(4);
    expect(engine.actions.notify.starts.map((context) => context.scope['batch'])).toEqual([
      'fase 1',
      'fase 2',
      'fase 3',
      'fase 4',
    ]);
    expect(statuses(run)).toEqual([
      ['0', 'fase 1', 'done'],
      ['1', 'fase 2', 'done'],
      ['2', 'fase 3', 'done'],
      ['3', 'fase 4', 'done'],
    ]);
    expect(run.items.every((item) => item.labelOrigin === 'user')).toBe(true);
    const loop = run.steps.find((entry) => entry.step === 'each');
    expect(loop?.status).toBe('succeeded');
    expect(loop?.output).toMatchObject({ count: 4, done: 4, skipped: 0, failed: 0 });
    expect((loop?.output?.['results'] as unknown[]).length).toBe(4);
    // Every entry of the sub-flow names its batch.
    expect(run.steps.filter((entry) => entry.step === 'work').map((entry) => entry.item)).toEqual([
      { index: 0, value: 'fase 1' },
      { index: 1, value: 'fase 2' },
      { index: 2, value: 'fase 3' },
      { index: 3, value: 'fase 4' },
    ]);
  });

  it('an empty list ends at once, with nothing run and "no batch" in the record — S-22', async () => {
    const engine = loops();
    const runId = await engine.run(FOREACH('[]'));
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(engine.actions.notify.count('work')).toBe(0);
    expect(run.items).toEqual([]);
    expect(run.steps[0]?.output).toMatchObject({ count: 0, results: [] });
  });

  it('reads the list from the inputs as the person’s, and from a step as the agent’s — S-24, S-19', async () => {
    const engine = loops();
    const fromInputs = await engine.run(
      `${FOREACH('"{{ inputs.batches }}"')}inputs:\n  batches: { type: list, label: Lotes }\n`,
      { batches: ['um', 'dois'] },
    );
    expect((await engine.read(fromInputs)).items.map((item) => item.labelOrigin)).toEqual([
      'user',
      'user',
    ]);

    engine.actions.notify.on('plan', () => ({
      kind: 'succeeded',
      output: { batches: ['três', 'quatro'] },
    }));
    const fromStep = await engine.run(
      flow(
        '  plan: { action: notify, message: p }\n  each:\n    action: foreach\n    items: "{{ steps.plan.output.batches }}"\n    steps:\n      work: { action: notify, message: "{{ item.label }}" }',
      ),
    );
    const run = await engine.read(fromStep);
    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => [item.label, item.labelOrigin])).toEqual([
      ['três', 'agent'],
      ['quatro', 'agent'],
    ]);
  });

  it('fails the loop with the path when the list is not one — S-26', async () => {
    const engine = loops();
    engine.actions.notify.on('plan', () => ({ kind: 'succeeded', output: { batches: 'texto' } }));
    const runId = await engine.run(
      flow(
        '  plan: { action: notify, message: p }\n  each:\n    action: foreach\n    items: "{{ steps.plan.output.batches }}"\n    steps:\n      work: { action: notify, message: w }',
      ),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('failed');
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'steps.plan.output.batches', expected: 'list' },
    });
  });

  it('skip goes on past a failed batch; stop fails the run there; escalate leaves it blocked — S-25', async () => {
    const failSecond = (_context: ActionContext, call: number): ActionOutcome =>
      call === 2
        ? { kind: 'failed', error: { kind: 'sessionFailed', params: { cause: 'x' } } }
        : { kind: 'succeeded', output: null };

    const skipping = loops();
    skipping.actions.notify.on('work', failSecond);
    const skipped = await skipping.read(
      await skipping.run(FOREACH('["a", "b", "c"]', '    onItemFailure: skip\n')),
    );
    expect(skipped.status).toBe('succeeded');
    expect(statuses(skipped)).toEqual([
      ['0', 'a', 'done'],
      ['1', 'b', 'failed'],
      ['2', 'c', 'done'],
    ]);
    // The failure the loop went past is closed — nothing waits for a remediation.
    expect(skipped.steps.some((entry) => runErrorOf(entry.error)?.open === true)).toBe(false);

    const stopping = loops();
    stopping.actions.notify.on('work', failSecond);
    const stopped = await stopping.read(
      await stopping.run(FOREACH('["a", "b", "c"]', '    onItemFailure: stop\n')),
    );
    expect(stopped.status).toBe('failed');
    expect(statuses(stopped)).toEqual([
      ['0', 'a', 'done'],
      ['1', 'b', 'failed'],
      ['2', 'c', 'pending'],
    ]);

    const escalating = loops();
    escalating.actions.notify.on('work', failSecond);
    const escalated = await escalating.read(
      await escalating.run(FOREACH('["a", "b", "c"]', '    onItemFailure: escalate\n')),
    );
    expect(escalated.status).toBe('failed');
    expect(escalated.items[1]?.status).toBe('blocked');
    expect(runErrorOf(escalated.steps.at(-1)?.error ?? null)?.open).toBe(true);
  });

  it('a retry of the failed batch picks it up again, and the loop goes on — S-25', async () => {
    const engine = loops();
    engine.actions.notify.on('work', (_context, call) =>
      call === 1
        ? { kind: 'failed', error: { kind: 'sessionFailed', params: { cause: 'x' } } }
        : { kind: 'succeeded', output: null },
    );
    const runId = await engine.run(FOREACH('["a", "b"]'));
    const failed = await engine.read(runId);
    const errorSeq = failed.steps.at(-1)?.seq as number;

    await engine.remediations.apply({
      runId,
      userId: failed.userId,
      action: 'retry',
      error: errorSeq,
      from: 'web',
    });
    await settle();
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(statuses(run)).toEqual([
      ['0', 'a', 'done'],
      ['1', 'b', 'done'],
    ]);
  });

  it('a flow that fails its batch with `fail` fails the batch, and skip goes on — S-25', async () => {
    const engine = loops();
    const runId = await engine.run(
      flow(
        '  each:\n    action: foreach\n    items: [a, b]\n    onItemFailure: skip\n    steps:\n      work: { action: notify, message: w, next: { fail: ruim } }',
      ),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => item.status)).toEqual(['failed', 'failed']);

    const strict = loops();
    const stopped = await strict.read(
      await strict.run(
        flow(
          '  each:\n    action: foreach\n    items: [a, b]\n    steps:\n      work: { action: notify, message: w, next: { fail: ruim } }',
        ),
      ),
    );
    expect(stopped.status).toBe('failed');
    expect(stopped.summary).toBe('ruim');
    expect(stopped.items.map((item) => item.status)).toEqual(['failed', 'pending']);
  });

  it('a run woken twice by the same fact runs its batch once — S-27', async () => {
    const engine = loops();
    engine.actions.notify.on('work', () => ({
      kind: 'waiting',
      wait: { kind: 'turn', reference: 's1' },
    }));
    engine.actions.notify.resumeWith = () => ({ kind: 'succeeded', output: null });
    const runId = await engine.run(FOREACH('["a"]'));

    const fact = { kind: 'turn' as const, reference: 's1', data: {} };
    const [first, second] = await Promise.all([
      engine.executor.wake(runId, fact),
      engine.executor.wake(runId, fact),
    ]);
    await settle();
    const run = await engine.read(runId);

    expect([first, second].filter(Boolean)).toHaveLength(1);
    expect(engine.actions.notify.count('work')).toBe(1);
    expect(run.status).toBe('succeeded');
    expect(statuses(run)).toEqual([['0', 'a', 'done']]);
  });

  it('gives the notes of the batches before to the next one, and none to the first — S-12, S-13', async () => {
    const engine = loops();
    engine.actions.notify.on('work', (_context, call) => note(`lote ${String(call)}`));
    const runId = await engine.run(FOREACH('["a", "b", "c"]'));
    const prompts = engine.actions.notify.starts.map((context) =>
      interpolate('Antes:\n<<<\n{{ run.handoffs | summaries | bullets }}\n>>>', context.scope),
    );

    expect(prompts).toEqual([
      'Antes:\n<<<\n\n>>>',
      'Antes:\n<<<\n- lote 1\n>>>',
      'Antes:\n<<<\n- lote 1\n- lote 2\n>>>',
    ]);
    const run = await engine.read(runId);
    expect(run.items.map((item) => item.handoff?.summary)).toEqual(['lote 1', 'lote 2', 'lote 3']);
  });

  it('a batch’s place and its loop are in the scope of its steps — S-20', async () => {
    const engine = loops();
    await engine.run(FOREACH('["x", "y"]'));

    expect(engine.actions.notify.starts.map((context) => context.scope['item'])).toEqual([
      { index: 0, number: 1, label: 'x', value: 'x' },
      { index: 1, number: 2, label: 'y', value: 'y' },
    ]);
    expect(engine.actions.notify.starts[0]?.scope['iteration']).toBeUndefined();
  });

  it('notifies each batch done and failed when notifyOn asks, with the person’s label — S-38, S-39', async () => {
    const engine = loops();
    engine.actions.notify.on('work', (_context, call) =>
      call === 2
        ? { kind: 'failed', error: { kind: 'sessionFailed', params: { cause: 'x' } } }
        : { kind: 'succeeded', output: null },
    );
    await engine.run(
      FOREACH('["a", "b", "c"]', '    onItemFailure: skip\n').replace(
        'trigger: { on: manual }',
        'trigger: { on: manual }\nnotifyOn: [itemDone, itemFailed]',
      ),
    );

    expect(
      engine.events.notices.map((notice) => [notice.kind, notice.item?.index, notice.item?.label]),
    ).toEqual([
      ['itemDone', 0, 'a'],
      ['itemFailed', 1, 'b'],
      ['itemDone', 2, 'c'],
    ]);
  });

  it('the label of a batch the agent named stays out of the notice — S-39', async () => {
    const engine = loops();
    engine.actions.notify.on('plan', () => ({ kind: 'succeeded', output: { batches: ['x'] } }));
    await engine.run(
      flow(
        '  plan: { action: notify, message: p }\n  each:\n    action: foreach\n    items: "{{ steps.plan.output.batches }}"\n    steps:\n      work: { action: notify, message: w }',
        'notifyOn: [itemDone]',
      ),
    );

    expect(engine.events.notices).toEqual([
      expect.objectContaining({ kind: 'itemDone', item: { index: 0, label: null } }),
    ]);
  });
});

const REPEAT = (until: string, extra = '') =>
  flow(
    `  loop:\n    action: repeat\n    until: ${until}\n${extra}    steps:\n      implement: { action: notify, message: "{{ iteration }}" }`,
  );

describe('repeat — plan 34, B-07', () => {
  it('repeats until the note says nothing is left: three iterations — S-28', async () => {
    const engine = loops();
    const left = [['b', 'c'], ['c'], []];
    engine.actions.notify.on('implement', (_context, call) =>
      note(`it ${String(call)}`, left[call - 1] ?? []),
    );
    const runId = await engine.run(
      REPEAT('{ steps.implement.output.remaining: { isEmpty: true } }'),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(engine.actions.notify.count('implement')).toBe(3);
    expect(engine.actions.notify.starts.map((context) => context.scope['iteration'])).toEqual([
      1, 2, 3,
    ]);
    expect(run.steps.find((entry) => entry.step === 'loop')?.output).toMatchObject({
      iterations: 3,
    });
    expect(run.items.map((item) => [item.label, item.labelOrigin, item.status])).toEqual([
      [null, 'agent', 'done'],
      [null, 'agent', 'done'],
      [null, 'agent', 'done'],
    ]);
  });

  it('nothing left after the first: one iteration — S-29', async () => {
    const engine = loops();
    engine.actions.notify.on('implement', () => note('tudo', []));
    const runId = await engine.run(
      REPEAT('{ steps.implement.output.remaining: { isEmpty: true } }'),
    );

    expect(engine.actions.notify.count('implement')).toBe(1);
    expect((await engine.read(runId)).status).toBe('succeeded');
  });

  it('stops at maxIterations with limitExceeded, and raising it goes on from the next — S-30', async () => {
    const engine = loops();
    // What is left shrinks each time — progress, only not enough of it (S-71 is the other case).
    const left = (call: number) =>
      Array.from({ length: 10 - call }, (_, index) => `x${String(index)}`);
    engine.actions.notify.on('implement', (_context, call) => note('falta', left(call)));
    const runId = await engine.run(
      REPEAT('{ steps.implement.output.remaining: { isEmpty: true } }', '    maxIterations: 2\n'),
    );
    const failed = await engine.read(runId);
    const loop = failed.steps.find((entry) => entry.step === 'loop');

    expect(failed.status).toBe('failed');
    expect(engine.actions.notify.count('implement')).toBe(2);
    expect(runErrorOf(loop?.error ?? null)).toMatchObject({
      kind: 'limitExceeded',
      params: { limit: 'maxIterations', max: 2 },
    });

    engine.actions.notify.on('implement', (_context, call) =>
      call >= 3 ? note('fim', []) : note('falta', left(call)),
    );
    await engine.remediations.apply({
      runId,
      userId: failed.userId,
      action: 'raiseLimitAndContinue',
      error: loop?.seq as number,
      value: 5,
      from: 'web',
    });
    await settle();
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(engine.actions.notify.count('implement')).toBe(3);
    // The third iteration is the third, not the first again.
    expect(engine.actions.notify.starts.at(-1)?.scope['iteration']).toBe(3);
    expect(run.limits['iterations']).toEqual({ loop: 5 });
  });
});

describe('a repeat that does not move — plan 34, B-14', () => {
  it('what is left the same in two iterations in a row is noProgress — S-71', async () => {
    const engine = loops();
    engine.actions.notify.on('implement', () => note('falta', ['a', 'b']));
    const runId = await engine.run(
      REPEAT('{ steps.implement.output.remaining: { isEmpty: true } }', '    maxIterations: 5\n'),
    );
    const run = await engine.read(runId);
    const loop = run.steps.find((entry) => entry.step === 'loop');

    expect(run.status).toBe('failed');
    expect(engine.actions.notify.count('implement')).toBe(2);
    expect(runErrorOf(loop?.error ?? null)).toMatchObject({
      kind: 'noProgress',
      params: { cause: 'remaining' },
    });
  });
});

describe('a list a person rejects — plan 34, B-08', () => {
  it('stops the run, with no batch run — S-35', async () => {
    const engine = loops();
    engine.actions.notify.on('approve', () => ({ kind: 'stop', output: { answers: [] } }));
    const runId = await engine.run(
      flow(
        '  approve: { action: notify, message: a }\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      work: { action: notify, message: w }',
      ),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('stopped');
    expect(run.finishedAt).not.toBeNull();
    expect(engine.actions.notify.count('work')).toBe(0);
    expect(run.steps[0]).toMatchObject({ status: 'succeeded', output: { answers: [] } });
  });
});

describe('loops inside loops — plan 34, B-06', () => {
  it('runs the inner loop for each outer batch, and both scopes reach the inner steps', async () => {
    const engine = loops();
    const runId = await engine.run(
      flow(
        '  outer:\n    action: foreach\n    items: [a, b]\n    as: phase\n    steps:\n      inner:\n        action: foreach\n        items: [x, y]\n        as: task\n        steps:\n          work: { action: notify, message: "{{ phase }}{{ task }}" }',
      ),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(
      engine.actions.notify.starts.map(
        (context) => `${String(context.scope['phase'])}${String(context.scope['task'])}`,
      ),
    ).toEqual(['ax', 'ay', 'bx', 'by']);
    expect(run.items.filter((item) => item.loop === 'inner')).toHaveLength(4);
    expect(run.items.every((item) => item.status === 'done')).toBe(true);
  });
});
