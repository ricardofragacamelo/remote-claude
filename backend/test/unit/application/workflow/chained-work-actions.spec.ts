import { describe, expect, it } from 'vitest';

import { ForeachAction, labelOf, RepeatAction } from '@application/workflow';
import { runErrorOf } from '@domain/workflow';
import { settle } from '../../../support/workflow/engine-harness';
import { actionsHarness, sessionStart, steps } from '../../../support/workflow/actions-harness';

/** The engine with the real actions of plans 32 and 34. */
function harness() {
  const h = actionsHarness();
  h.registry.register(new ForeachAction(50));
  h.registry.register(new RepeatAction());
  return h;
}

/** A note a batch session answers with. */
function noteOf(summary: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: 'done',
    summary,
    filesChanged: ['src/a.ts'],
    decisionsTaken: [],
    remaining: [],
    openIssues: [],
    needsDecision: [],
    ...overrides,
  };
}

const BATCHES = (items: string) =>
  steps(
    `  each:\n    action: foreach\n    items: ${items}\n    as: batch\n    steps:\n${sessionStart('implement', '    output: handoff\n').replace(/^/gm, '    ')}`,
  );

describe('a batch session and its note — plan 34, B-04, B-05', () => {
  it('asks the engine for the note, keeps it whole, and opens one session per batch — S-08, S-21', async () => {
    const h = harness();
    const runId = await h.run(BATCHES('["fase 1", "fase 2"]'));

    expect(h.sessions.opened[0]?.outputSchema).toMatchObject({
      type: 'object',
      required: expect.arrayContaining(['status', 'summary', 'remaining', 'needsDecision']),
    });
    expect(h.sessions.opened[0]?.item).toBe(0);
    await h.turn(runId, 'S1', { structured: noteOf('primeiro') });
    expect(h.sessions.opened[1]?.item).toBe(1);
    await h.turn(runId, 'S2', { structured: noteOf('segundo') });
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(h.sessions.opened).toHaveLength(2);
    expect(run.items.map((item) => [item.status, item.visits, item.handoff?.summary])).toEqual([
      ['done', 1, 'primeiro'],
      ['done', 1, 'segundo'],
    ]);
    const first = run.steps.find((entry) => entry.step === 'implement');
    expect(first?.output).toMatchObject({
      handoff: { summary: 'primeiro', filesChanged: ['src/a.ts'] },
      structured: { summary: 'primeiro' },
    });
  });

  it('fails the step with invalidOutput and the raw output when the note does not hold — S-11', async () => {
    const h = harness();
    const runId = await h.run(BATCHES('["a"]'));
    await h.turn(runId, 'S1', { structured: { status: 'talvez', summary: 'x' } });
    const run = await h.read(runId);
    const error = runErrorOf(run.steps.find((entry) => entry.step === 'implement')?.error ?? null);

    expect(run.status).toBe('failed');
    expect(error).toMatchObject({ kind: 'invalidOutput', open: true });
    expect(error?.details).toContain('talvez');
    expect(run.items[0]?.status).toBe('failed');
  });

  it('fails a note with questions nobody could answer — S-10', async () => {
    const h = harness();
    const runId = await h.run(BATCHES('["a"]'));
    await h.turn(runId, 'S1', {
      structured: noteOf('x', { needsDecision: [{ question: 'q', options: [{ label: 'só' }] }] }),
    });
    const error = runErrorOf(
      (await h.read(runId)).steps.find((entry) => entry.step === 'implement')?.error ?? null,
    );

    expect(error).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'needsDecision[0].options', expected: 'twoToFour' },
    });
  });

  it('keeps the raw text of an output the engine said was invalid — S-11', async () => {
    const h = harness();
    const runId = await h.run(BATCHES('["a"]'));
    await h.turn(runId, 'S1', {
      outputInvalid: true,
      structured: null,
      lastMessage: 'texto solto',
    });
    const error = runErrorOf(
      (await h.read(runId)).steps.find((entry) => entry.step === 'implement')?.error ?? null,
    );

    expect(error).toMatchObject({ kind: 'invalidOutput', details: 'texto solto' });
  });

  it('a note cut at its ceiling is the one the next batch reads — S-15', async () => {
    const h = harness();
    const runId = await h.run(BATCHES('["a", "b"]'));
    await h.turn(runId, 'S1', { structured: noteOf('x'.repeat(20_000)) });
    const run = await h.read(runId);

    expect(run.items[0]?.handoff?.summary).toHaveLength(4_000);
    expect(h.sessions.opened).toHaveLength(2);
  });
});

const PLANNER =
  sessionStart('plan', '    output:\n      schema:\n        batches: { type: list, of: text }\n') +
  '  approve:\n    action: decision.request\n    title: Aprovar os lotes\n    questions:\n      - id: batches\n        prompt: Estes lotes?\n        kind: list\n        items: "{{ steps.plan.output.batches }}"\n' +
  '  each:\n    action: foreach\n    items: "{{ steps.approve.output.lists.batches }}"\n    as: batch\n    steps:\n      work: { action: notify, message: "{{ batch }}" }';

describe('the planner — plan 34, B-08', () => {
  async function planned(batches: unknown[], head = '') {
    const h = harness();
    const runId = await h.run(steps(PLANNER, head));
    await h.turn(runId, 'S1', { structured: { batches } });
    const run = await h.read(runId);
    return { h, runId, run, decisionId: String(run.wait?.reference) };
  }

  async function answer(
    h: ReturnType<typeof harness>,
    runId: string,
    decisionId: string,
    answers: unknown[],
  ) {
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: decisionId,
      data: { status: 'answered', answers, by: 'user', from: 'web' },
    });
    await settle();
    return h.read(runId);
  }

  it('opens a list decision with the proposed batches, and runs them approved as they are — S-33', async () => {
    const { h, runId, run, decisionId } = await planned(['um', 'dois', 'três', 'quatro']);

    expect(run.status).toBe('waiting');
    expect(h.desk.opened[0]?.questions[0]).toMatchObject({
      kind: 'list',
      items: ['um', 'dois', 'três', 'quatro'],
      itemsMax: 50,
    });
    expect(h.desk.opened[0]?.questions[0]).not.toHaveProperty('itemsNotice');
    const done = await answer(h, runId, decisionId, [
      { questionId: 'batches', selected: ['approve'], items: ['um', 'dois', 'três', 'quatro'] },
    ]);

    expect(done.status).toBe('succeeded');
    expect(done.items.map((item) => [item.label, item.labelOrigin])).toEqual([
      ['um', 'agent'],
      ['dois', 'agent'],
      ['três', 'agent'],
      ['quatro', 'agent'],
    ]);
  });

  it('runs the list as edited, and keeps the proposal and the approved one — S-34', async () => {
    const { h, runId, decisionId } = await planned(['um', 'dois', 'três', 'quatro']);
    const done = await answer(h, runId, decisionId, [
      { questionId: 'batches', selected: ['approve'], items: ['três', 'dois renomeado', 'um'] },
    ]);

    expect(done.items.map((item) => item.label)).toEqual(['três', 'dois renomeado', 'um']);
    expect(done.steps.find((entry) => entry.step === 'plan')?.output).toMatchObject({
      structured: { batches: ['um', 'dois', 'três', 'quatro'] },
    });
    expect(done.steps.find((entry) => entry.step === 'approve')?.output).toMatchObject({
      lists: { batches: ['três', 'dois renomeado', 'um'] },
    });
  });

  it('a rejected list stops the run, with no batch session — S-35', async () => {
    const { h, runId, decisionId } = await planned(['um']);
    const done = await answer(h, runId, decisionId, [
      { questionId: 'batches', selected: ['reject'] },
    ]);

    expect(done.status).toBe('stopped');
    expect(done.items).toEqual([]);
    expect(h.notifier.messages).toHaveLength(0);
  });

  it('an empty list, or one past the ceiling, is a decision with the warning — S-36', async () => {
    const empty = await planned([]);
    expect(empty.h.desk.opened[0]?.questions[0]).toMatchObject({
      items: [],
      itemsNotice: 'empty',
    });
    expect(empty.run.status).toBe('waiting');

    const many = await planned(Array.from({ length: 60 }, (_, index) => `lote ${String(index)}`));
    expect(many.h.desk.opened[0]?.questions[0]).toMatchObject({ itemsNotice: 'tooMany' });
    expect((many.h.desk.opened[0]?.questions[0]?.['items'] as unknown[]).length).toBe(50);
  });

  it('a list template that reads no list is an empty proposal', async () => {
    const h = harness();
    const runId = await h.run(
      steps(
        '  approve:\n    action: decision.request\n    title: T\n    questions:\n      - prompt: Lotes?\n        kind: list\n        items: "sem template"\n',
      ),
    );

    expect((await h.read(runId)).status).toBe('waiting');
    expect(h.desk.opened[0]?.questions[0]).toMatchObject({ items: [], itemsNotice: 'empty' });
  });

  it('a list written out is proposed as it is', async () => {
    const h = harness();
    await h.run(
      steps(
        '  approve:\n    action: decision.request\n    title: T\n    questions:\n      - prompt: Lotes?\n        kind: list\n        items: [a, b]\n',
      ),
    );

    expect(h.desk.opened[0]?.questions[0]).toMatchObject({ items: ['a', 'b'] });
  });
});

describe('the label of a batch — plan 34, B-06', () => {
  it('is the text, the label, title or name of an object, or the value written out', () => {
    expect(labelOf('fase 1')).toBe('fase 1');
    expect(labelOf({ label: 'L' })).toBe('L');
    expect(labelOf({ title: 'T' })).toBe('T');
    expect(labelOf({ name: 'N' })).toBe('N');
    expect(labelOf({ other: 1 })).toBe('{"other":1}');
    expect(labelOf(3)).toBe('3');
    expect(labelOf(['a'])).toBe('["a"]');
    expect(labelOf('x'.repeat(3_000))).toHaveLength(2_000);
  });

  it('a list past the ceiling of a foreach fails its step', async () => {
    const h = harness();
    h.registry.replace(new ForeachAction(2));
    const runId = await h.run(
      steps(
        '  each:\n    action: foreach\n    items: [a, b, c]\n    steps:\n      w: { action: notify, message: m }',
      ),
    );

    expect(runErrorOf((await h.read(runId)).steps[0]?.error ?? null)).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'items', expected: 'atMost2' },
    });
  });

  it('an items template that is no single expression fails with what it said', async () => {
    const h = harness();
    const runId = await h.run(
      steps(
        '  each:\n    action: foreach\n    items: "lotes: {{ inputs.x }}"\n    steps:\n      w: { action: notify, message: m }',
        'inputs:\n  x: { type: text, label: X, default: a }',
      ),
    );

    expect(runErrorOf((await h.read(runId)).steps[0]?.error ?? null)).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'lotes: {{ inputs.x }}', expected: 'list' },
    });
  });
});
