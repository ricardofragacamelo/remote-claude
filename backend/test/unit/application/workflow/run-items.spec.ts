import { describe, expect, it } from 'vitest';

import type { RunItemRecord, RunStepRecord, StoredRun } from '@application/workflow';
import {
  maxIterationsOf,
  onItemFailureOf,
  withItem,
  currentItemOf,
  handoffIn,
  handoffsOf,
  itemAt,
  itemOnStart,
  itemText,
  loopEntryOf,
  loopScope,
  movedItem,
  newItem,
} from '@application/workflow';
import type { WorkflowStep } from '@domain/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

const NOW = new Date('2026-12-10T10:00:00.000Z');

function anItem(overrides: Partial<RunItemRecord> = {}): RunItemRecord {
  return {
    loop: 'each',
    loopSeq: 1,
    index: 0,
    label: 'a',
    labelOrigin: 'user',
    value: 'a',
    status: 'running',
    attempts: 0,
    visits: 0,
    startedAt: NOW,
    finishedAt: null,
    handoff: null,
    verification: null,
    commit: null,
    ...overrides,
  };
}

function anEntry(seq: number, step: string, status: RunStepRecord['status']): RunStepRecord {
  return {
    seq,
    step,
    action: 'foreach',
    item: null,
    visit: 1,
    attempt: 1,
    status,
    startedAt: NOW,
    finishedAt: null,
    cost: null,
    session: null,
    prompt: null,
    output: null,
    error: null,
    guidance: null,
    waitingFor: null,
  };
}

const step = (action: string) => ({ action }) as WorkflowStep;

describe('a batch moving with its steps — plan 34, B-05', () => {
  it('starts running, verifies, is fixed with one more attempt, and verified again — S-16', () => {
    const pending = anItem({ status: 'pending', startedAt: null });
    const running = itemOnStart(pending, step('session.start'), NOW);
    expect(running).toMatchObject({ status: 'running', visits: 1, startedAt: NOW });

    const verifying = itemOnStart(running, step('verify'), NOW);
    expect(verifying.status).toBe('verifying');

    const fixing = itemOnStart(verifying, step('session.start'), NOW);
    expect(fixing).toMatchObject({ status: 'fixing', attempts: 1, visits: 2 });

    const stillFixing = itemOnStart(fixing, step('session.start'), NOW);
    expect(stillFixing).toMatchObject({ status: 'fixing', attempts: 1, visits: 3 });

    expect(itemOnStart(fixing, step('notify'), NOW).status).toBe('fixing');
    expect(itemOnStart(fixing, step('verify'), NOW).status).toBe('verifying');
  });

  it('a step that starts verifying a batch nobody started starts it first', () => {
    expect(itemOnStart(anItem({ status: 'pending' }), step('verify'), NOW).status).toBe(
      'verifying',
    );
  });

  it('a batch that waited or failed goes back to work with the next step', () => {
    expect(itemOnStart(anItem({ status: 'blocked' }), step('notify'), NOW).status).toBe('running');
    expect(itemOnStart(anItem({ status: 'failed' }), step('notify'), NOW).status).toBe('running');
  });

  it('a settled batch keeps when it ended; a running one has no end', () => {
    expect(movedItem(anItem(), 'done', NOW).finishedAt).toEqual(NOW);
    expect(
      movedItem(anItem({ status: 'failed', finishedAt: NOW }), 'running', NOW).finishedAt,
    ).toBeNull();
    expect(() => movedItem(anItem({ status: 'done' }), 'running', NOW)).toThrow();
  });
});

describe('the batch of a loop in course — plan 34, B-06', () => {
  const definition = definitionOf(
    workflowText(
      'steps:\n  each:\n    action: foreach\n    items: [a, b]\n    as: batch\n    steps:\n      work: { action: notify, message: m }\n  after: { action: notify, message: m }',
    ),
  ).definition;

  it('finds the loop entry in course, and its batch — the last one that started', () => {
    const run = {
      steps: [anEntry(1, 'each', 'succeeded'), anEntry(5, 'each', 'running')],
      items: [
        anItem({ loopSeq: 1, index: 0 }),
        anItem({ loopSeq: 5, index: 0, status: 'done' }),
        anItem({ loopSeq: 5, index: 1, label: 'b', value: 'b' }),
        anItem({ loopSeq: 5, index: 2, startedAt: null, status: 'pending' }),
      ],
    } as unknown as StoredRun;

    expect(loopEntryOf(run, 'each')?.seq).toBe(5);
    expect(loopEntryOf(run, 'none')).toBeNull();
    expect(loopEntryOf({ steps: [] }, 'each', [anEntry(9, 'each', 'waiting')])?.seq).toBe(9);
    expect(currentItemOf(run, 5)?.index).toBe(1);
    expect(currentItemOf(run, 7)).toBeNull();
    expect(itemAt(run, definition, 'work')?.label).toBe('b');
    expect(itemAt(run, definition, 'after')).toBeNull();
    expect(loopScope(run, definition, 'work')).toEqual({
      batch: 'b',
      item: { index: 1, number: 2, label: 'b', value: 'b' },
    });
    expect(loopScope(run, definition, 'after')).toEqual({});
  });

  it('gives nothing for a loop whose entry is gone, and the label for a batch with no value', () => {
    const gone = { steps: [], items: [] } as unknown as StoredRun;
    expect(itemAt(gone, definition, 'work')).toBeNull();
    expect(loopScope(gone, definition, 'work')).toEqual({});

    const noValue = {
      steps: [anEntry(1, 'each', 'running')],
      items: [anItem({ value: null, label: null, index: 2 })],
    } as unknown as StoredRun;
    expect(loopScope(noValue, definition, 'work')).toMatchObject({ batch: '#3' });
    expect(loopScope({ ...noValue, items: [] } as StoredRun, definition, 'work')).toEqual({});
  });

  it('names a batch by its label, or by its number', () => {
    expect(itemText(anItem())).toBe('a');
    expect(itemText(anItem({ label: null, index: 4 }))).toBe('#5');
  });

  it('reads the notes the batches left, in order, and the note an output carries', () => {
    const note = { summary: 's' } as RunItemRecord['handoff'];
    expect(handoffsOf({ items: [anItem({ handoff: note }), anItem()] })).toEqual([note]);
    expect(handoffIn({ handoff: note })).toBe(note);
    expect(handoffIn({ handoff: 'x' })).toBeNull();
    expect(handoffIn(null)).toBeNull();
  });

  it('starts a batch pending, with nothing done yet', () => {
    const loop = { name: 'each' } as WorkflowStep;
    expect(newItem(loop, 3, 1, { label: 'x', labelOrigin: 'agent', value: { id: 1 } })).toEqual(
      anItem({
        loopSeq: 3,
        index: 1,
        label: 'x',
        labelOrigin: 'agent',
        value: { id: 1 },
        status: 'pending',
        startedAt: null,
      }),
    );
  });
});

describe('the rules of a loop — plan 34, B-06, B-07', () => {
  const definition = definitionOf(
    workflowText('steps:\n  a: { action: notify, message: m }'),
  ).definition;

  it('a foreach says what a failure does; a repeat always stops', () => {
    const foreach = (policy?: string) =>
      ({
        action: 'foreach',
        fields: policy === undefined ? {} : { onItemFailure: policy },
      }) as WorkflowStep;

    expect(onItemFailureOf(foreach('skip'))).toBe('skip');
    expect(onItemFailureOf(foreach('escalate'))).toBe('escalate');
    expect(onItemFailureOf(foreach('stop'))).toBe('stop');
    expect(onItemFailureOf(foreach())).toBe('stop');
    expect(
      onItemFailureOf({
        action: 'repeat',
        fields: { onItemFailure: 'skip' },
      } as unknown as WorkflowStep),
    ).toBe('stop');
  });

  it('the iterations of a repeat: raised, written, or the workflow’s', () => {
    const loop = { name: 'loop', fields: { maxIterations: 7 } } as unknown as WorkflowStep;

    expect(maxIterationsOf({ limits: { iterations: { loop: 9 } } }, loop, definition)).toBe(9);
    expect(maxIterationsOf({ limits: { iterations: { other: 9 } } }, loop, definition)).toBe(7);
    expect(maxIterationsOf({ limits: {} }, { ...loop, fields: {} }, definition)).toBe(10);
  });

  it('puts a batch in place of the one of the same loop and index, or adds it', () => {
    const first = anItem();
    const moved = anItem({ status: 'done' });
    const other = anItem({ index: 1 });

    expect(withItem([first, other], moved)).toEqual([other, moved]);
    expect(withItem([first], null)).toEqual([first]);
  });
});
