import { describe, expect, it } from 'vitest';

import {
  batchesOf,
  batchName,
  costOf,
  currentBatch,
  decisionsOf,
  durationOf,
  errorsOf,
  hasEnded,
  progressOf,
  skipReasonOf,
  stepsOf,
  verificationLine,
} from '@/features/workflow/lib/batches';
import {
  aBatch,
  aRemediation,
  aRun,
  aRunStep,
  aStepError,
} from '../../../../support/workflow-runs';

describe('the batches of a run, as the panel reads them — plan 34, B-31', () => {
  it('keeps, of each loop, the batches of its latest entry only', () => {
    const run = aRun('r', {
      items: [
        aBatch(0, { loopSeq: 1 }),
        aBatch(0, { loopSeq: 7 }),
        aBatch(1, { loopSeq: 7 }),
        aBatch(0, { loop: 'other', loopSeq: 3 }),
      ],
    });

    expect(batchesOf(run).map((item) => [item.loop, item.loopSeq, item.index])).toEqual([
      ['each', 7, 0],
      ['each', 7, 1],
      ['other', 3, 0],
    ]);
    expect(batchesOf(aRun('r'))).toEqual([]);
  });

  it('counts the settled and the done, and finds the batch at work — S-181, S-186', () => {
    const items = [
      aBatch(0, { status: 'done' }),
      aBatch(1, { status: 'skipped' }),
      aBatch(2, { status: 'fixing' }),
      aBatch(3, { status: 'verifying' }),
      aBatch(4),
    ];

    expect(progressOf(items)).toEqual({ settled: 2, done: 1, total: 5 });
    expect(currentBatch(items)?.index).toBe(3);
    expect(currentBatch([aBatch(0)])).toBeNull();
  });

  it('names a batch by its label, or its number on a repeat', () => {
    expect(batchName(aBatch(0))).toBe('batch 1');
    expect(batchName(aBatch(4, { label: null }))).toBe('#5');
  });

  it('finds the steps of a batch in its own loop entry, what they cost and the decisions they opened', () => {
    const run = aRun('r', {
      steps: [
        aRunStep(1, { step: 'each' }),
        aRunStep(2, { item: { index: 0, value: 'a' }, cost: '0.10' }),
        aRunStep(3, { item: { index: 1, value: 'b' }, cost: null }),
        aRunStep(4, { item: { index: 0, value: 'a' }, cost: '0.205' }),
        aRunStep(5, { step: 'each' }),
        aRunStep(6, { item: { index: 0, value: 'a' }, cost: '9' }),
      ],
      decisions: [
        {
          id: 'd',
          seq: 4,
          step: 's',
          title: 'T',
          status: 'open',
          answers: null,
          by: null,
          from: null,
          at: null,
        },
      ],
    });
    const steps = stepsOf(run, aBatch(0));

    expect(steps.map((step) => step.seq)).toEqual([2, 4]);
    expect(costOf(steps)).toBe('0.30');
    expect(costOf(stepsOf(run, aBatch(1)))).toBeNull();
    expect(decisionsOf(run, steps).map((decision) => decision.id)).toEqual(['d']);
    expect(stepsOf(run, aBatch(0, { loopSeq: 5 })).map((step) => step.seq)).toEqual([6]);
  });

  it('says how long a batch took, or has taken so far', () => {
    const start = '2026-12-06T12:00:00.000Z';
    expect(durationOf(aBatch(0), 0)).toBeNull();
    expect(
      durationOf(aBatch(0, { startedAt: start, finishedAt: '2026-12-06T12:00:05.000Z' }), 0),
    ).toBe(5_000);
    expect(durationOf(aBatch(0, { startedAt: start }), Date.parse(start) + 2_000)).toBe(2_000);
    expect(durationOf(aBatch(0, { startedAt: start }), 0)).toBe(0);
  });

  it('reads the first line a verification counted — S-182', () => {
    const verification = (summary: string) =>
      aBatch(0, { verification: { passed: true, exitCode: 0, summary } });

    expect(verificationLine(aBatch(0))).toBeNull();
    expect(verificationLine(verification('\n  112 passed \nok'))).toBe('112 passed');
    expect(verificationLine(verification('   '))).toBeNull();
  });

  it('says why a batch was skipped: the error a skip remedied, or a control — D-80', () => {
    const error = aStepError({ open: false });
    const run = aRun('r', {
      steps: [
        aRunStep(2, { item: { index: 0, value: 'a' }, error }),
        aRunStep(3, { item: { index: 1, value: 'b' }, error }),
      ],
      remediations: [
        aRemediation('skipItem', { errorSeq: 2 }),
        aRemediation('retry', { errorSeq: 3 }),
      ],
    });

    expect(skipReasonOf(run, aBatch(0))).toEqual({ kind: 'error', error });
    expect(skipReasonOf(run, aBatch(1))).toEqual({ kind: 'control' });
    expect(errorsOf(run.steps)).toHaveLength(2);
  });

  it('knows a run that ended', () => {
    expect(['succeeded', 'failed', 'stopped'].every(hasEnded)).toBe(true);
    expect(['running', 'paused', 'interrupted'].some(hasEnded)).toBe(false);
  });
});
