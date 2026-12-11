import { describe, expect, it } from 'vitest';

import { LoopFlow } from '@application/workflow';
import type {
  LoopHost,
  RunItemRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
} from '@application/workflow';
import type { StepTarget, WorkflowStep } from '@domain/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

const NOW = new Date('2026-12-10T10:00:00.000Z');

const definition = definitionOf(
  workflowText(
    'steps:\n  each:\n    action: foreach\n    items: [a, b]\n    onItemFailure: escalate\n    steps:\n      work: { action: notify, message: m }',
  ),
).definition;
const loop = definition.steps.get('each') as WorkflowStep;

function item(overrides: Partial<RunItemRecord> = {}): RunItemRecord {
  return {
    loop: 'each',
    loopSeq: 1,
    index: 0,
    label: 'a',
    labelOrigin: 'user',
    value: 'a',
    status: 'running',
    attempts: 0,
    visits: 1,
    startedAt: NOW,
    finishedAt: null,
    handoff: null,
    verification: null,
    commit: null,
    ...overrides,
  };
}

function entry(seq: number, step: string, status: RunStepRecord['status']): RunStepRecord {
  return {
    seq,
    step,
    action: step === 'each' ? 'foreach' : 'notify',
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

function runOf(steps: RunStepRecord[], items: RunItemRecord[]): StoredRun {
  return {
    id: 'r1',
    depth: 0,
    version: 1,
    inputs: {},
    trigger: { on: 'manual' },
    steps,
    items,
    position: null,
    limits: {},
  } as unknown as StoredRun;
}

/** A host that records what the loop asked of it; a write is refused when [refuse] says so. */
function host(refuse = false) {
  const calls: {
    what: string;
    target?: StepTarget;
    items?: readonly RunItemRecord[];
    change?: RunTransition;
  }[] = [];
  const notices: string[] = [];
  const fake: LoopHost = {
    write: (_run, _definition, _reason, change) => {
      calls.push({ what: 'write', change });
      return Promise.resolve(refuse ? null : (runOf([], []) as StoredRun));
    },
    follow: (_run, _definition, target, _steps, _reason, _from, items) => {
      calls.push({ what: 'follow', target, items });
      return Promise.resolve(true);
    },
    failRunNow: (_run, _definition, _entry, _reason, items) => {
      calls.push({ what: 'fail', items });
      return Promise.resolve(false);
    },
    notify: (_run, _definition, kind) => {
      notices.push(kind);
    },
    remediationContext: () => ({ available: ['stop'], allowed: null, canResume: false }),
    escalated: () => {
      calls.push({ what: 'escalated' });
      return Promise.resolve();
    },
    committed: (_run, _definition, item) => Promise.resolve(item),
    resumeParked: () => Promise.resolve(false),
    now: () => NOW,
    matcher: () => ({ accepts: () => true, test: () => false }),
  };
  return { fake, calls, notices };
}

describe('the loops at their edges — plan 34, B-06', () => {
  it('a batch that ends with its loop gone ends the flow', async () => {
    const { fake, calls } = host();
    await new LoopFlow(fake).itemEnded(runOf([], []), definition, loop, [], [], 'done');

    expect(calls).toEqual([{ what: 'follow', target: { kind: 'end' }, items: [] }]);
  });

  it('a batch already settled stays as it is, and one never started is none', async () => {
    const { fake, calls } = host();
    const flow = new LoopFlow(fake);
    const skipped = item({ status: 'skipped', finishedAt: NOW });
    await flow.itemEnded(
      runOf([entry(1, 'each', 'running')], [skipped]),
      definition,
      loop,
      [],
      [],
      'done',
    );
    expect(calls[0]?.items?.[0]).toEqual(skipped);

    await flow.itemEnded(
      runOf([entry(1, 'each', 'running')], [item({ startedAt: null, status: 'pending' })]),
      definition,
      loop,
      [],
      [],
      'done',
    );
    expect(calls[1]?.what).toBe('write');
  });

  it('a failure with the loop gone fails the run with no batch to move', async () => {
    const { fake, calls, notices } = host();
    const flow = new LoopFlow(fake);
    await flow.itemFailed(
      runOf([], []),
      definition,
      loop,
      { entry: entry(2, 'work', 'failed') },
      [],
      [],
      'x',
    );
    await flow.itemFailed(
      runOf([], []),
      definition,
      loop,
      { target: { kind: 'fail', reason: 'r' } },
      [],
      [],
      'x',
    );

    expect(calls.map((call) => [call.what, call.items])).toEqual([
      ['fail', []],
      ['escalated', undefined],
      ['follow', []],
    ]);
    expect(notices).toEqual([]);
  });

  it('escalating leaves the batch blocked, and a settled one as it was', async () => {
    const { fake, calls, notices } = host();
    const flow = new LoopFlow(fake);
    await flow.itemFailed(
      runOf([entry(1, 'each', 'running')], [item()]),
      definition,
      loop,
      { entry: entry(2, 'work', 'failed') },
      [],
      [],
      'x',
    );
    expect(calls[0]?.items?.[0]?.status).toBe('blocked');

    const done = item({ status: 'done', finishedAt: NOW });
    await flow.itemFailed(
      runOf([entry(1, 'each', 'running')], [done]),
      definition,
      loop,
      { entry: entry(2, 'work', 'failed') },
      [],
      [],
      'x',
    );
    // The first failure escalated: its decision opens; the second one finds its batch settled.
    expect(calls.map((call) => call.what)).toEqual(['fail', 'escalated', 'fail', 'escalated']);
    expect(calls[2]?.items?.[0]).toEqual(done);
    // The escalated batch is a failure the person is told of (S-103); the settled one is not.
    expect(notices).toEqual(['itemFailed']);
  });

  it('says nothing of a batch whose start another writer beat', async () => {
    const { fake, notices } = host(true);
    const moved = await new LoopFlow(fake).itemEnded(
      runOf(
        [entry(1, 'each', 'running')],
        [item(), item({ index: 1, status: 'pending', startedAt: null })],
      ),
      definition,
      loop,
      [],
      [],
      'done',
    );

    expect(moved).toBe(false);
    expect(notices).toEqual([]);
  });
});
