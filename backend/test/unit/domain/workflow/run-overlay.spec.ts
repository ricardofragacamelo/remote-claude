import { describe, expect, it } from 'vitest';
import { overlayRun } from '@domain/workflow';
import type { OverlaidGraph, RunTrace, TraceEntry } from '@domain/workflow';

/** trigger → build → review → end, with a loop `each` holding `fix`, after review. */
const GRAPH: OverlaidGraph = {
  nodes: [
    { id: '$trigger', group: null },
    { id: 'build', group: null },
    { id: 'review', group: null },
    { id: 'each', group: null },
    { id: 'fix', group: 'each' },
    { id: 'nested', group: 'inner' },
    { id: 'inner', group: 'each' },
    { id: '$end', group: null },
  ],
  edges: [
    { id: '$trigger>build:next', from: '$trigger', to: 'build' },
    { id: 'build>review:next', from: 'build', to: 'review' },
    { id: 'review>build:loopBack', from: 'review', to: 'build' },
    { id: 'review>$end:next', from: 'review', to: '$end' },
  ],
};

function entry(
  seq: number,
  step: string,
  status: string,
  more: Partial<TraceEntry> = {},
): TraceEntry {
  return { seq, step, item: null, status, waitingFor: null, openError: null, ...more };
}

function trace(more: Partial<RunTrace>): RunTrace {
  return { finished: false, succeeded: false, position: null, entries: [], items: [], ...more };
}

function stateOf(result: ReturnType<typeof overlayRun>, node: string) {
  return result.states.find((state) => state.node === node);
}

describe('overlayRun — a run drawn on its graph (plan 36, B-22)', () => {
  it('S-107 a run that succeeded marks every node it went through done, with visits, and counts the edges', () => {
    const result = overlayRun(
      GRAPH,
      trace({
        finished: true,
        succeeded: true,
        entries: [
          entry(1, 'build', 'succeeded'),
          entry(2, 'review', 'succeeded'),
          entry(3, 'build', 'succeeded'),
          entry(4, 'review', 'succeeded'),
        ],
      }),
      null,
    );
    expect(stateOf(result, 'build')).toEqual({
      node: 'build',
      state: 'done',
      visits: 2,
      current: false,
      seqs: [1, 3],
    });
    expect(result.edges).toEqual([
      { edge: '$trigger>build:next', count: 1 },
      { edge: 'build>review:next', count: 2 },
      { edge: 'review>build:loopBack', count: 1 },
      { edge: 'review>$end:next', count: 1 },
    ]);
    expect(result.current).toBeNull();
    expect(result.item).toBeNull();
  });

  it('S-108 a run in course marks the step it is at running and current', () => {
    const result = overlayRun(
      GRAPH,
      trace({
        position: { step: 'review', item: null },
        entries: [entry(1, 'build', 'succeeded'), entry(2, 'review', 'running')],
      }),
      null,
    );
    expect(stateOf(result, 'review')).toMatchObject({ state: 'running', current: true });
    expect(result.current).toBe('review');
    expect(result.edges.map((edge) => edge.edge)).not.toContain('review>$end:next');
  });

  it('S-108 a step waiting for a decision waits for a human; waiting for anything else still runs', () => {
    const decision = overlayRun(
      GRAPH,
      trace({
        position: { step: 'review', item: null },
        entries: [entry(1, 'review', 'waiting', { waitingFor: 'decision' })],
      }),
      null,
    );
    expect(stateOf(decision, 'review')?.state).toBe('waiting');
    const turn = overlayRun(
      GRAPH,
      trace({ entries: [entry(1, 'review', 'waiting', { waitingFor: 'turn' })] }),
      null,
    );
    expect(stateOf(turn, 'review')?.state).toBe('running');
    const pending = overlayRun(GRAPH, trace({ entries: [entry(1, 'review', 'pending')] }), null);
    expect(stateOf(pending, 'review')?.state).toBe('running');
  });

  it('S-109 a step that failed and was remediated shows both visits and the state of the last', () => {
    const result = overlayRun(
      GRAPH,
      trace({
        entries: [entry(4, 'build', 'succeeded'), entry(2, 'build', 'failed')],
      }),
      null,
    );
    expect(stateOf(result, 'build')).toMatchObject({ state: 'done', visits: 2, seqs: [2, 4] });
  });

  it('S-109 an error still open carries the remediations offered, and only those', () => {
    const result = overlayRun(
      GRAPH,
      trace({
        entries: [
          entry(1, 'build', 'failed', { openError: { remediations: ['retry', 'skip'] } }),
          entry(2, 'fix', 'failed', { item: 1, openError: { remediations: [] } }),
        ],
        items: [{ loop: 'each', index: 0, label: null, status: 'done' }],
      }),
      0,
    );
    expect(stateOf(result, 'build')?.state).toBe('failed');
    expect(result.errors).toEqual([
      { seq: 1, node: 'build', item: null, remediations: ['retry', 'skip'] },
      { seq: 2, node: 'fix', item: 1, remediations: [] },
    ]);
  });

  it('S-110 with batches, the states are the batch asked for', () => {
    const items = [
      { loop: 'each', index: 0, label: 'a', status: 'done' },
      { loop: 'each', index: 1, label: 'b', status: 'running' },
    ];
    const entries = [
      entry(1, 'fix', 'succeeded', { item: 0 }),
      entry(2, 'fix', 'running', { item: 1 }),
    ];
    expect(stateOf(overlayRun(GRAPH, trace({ entries, items }), 0), 'fix')?.state).toBe('done');
    expect(overlayRun(GRAPH, trace({ entries, items }), 0).item).toBe(0);
  });

  it('S-110 with no batch asked, the batch the run is in, else the last that started, else the first', () => {
    const entries = [
      entry(1, 'fix', 'succeeded', { item: 0 }),
      entry(2, 'fix', 'running', { item: 1 }),
    ];
    const started = [
      { loop: 'each', index: 0, label: null, status: 'done' },
      { loop: 'each', index: 1, label: null, status: 'running' },
      { loop: 'each', index: 2, label: null, status: 'pending' },
    ];
    const at = overlayRun(
      GRAPH,
      trace({ entries, items: started, position: { step: 'fix', item: 0 } }),
      null,
    );
    expect(at.item).toBe(0);
    expect(overlayRun(GRAPH, trace({ entries, items: started }), null).item).toBe(1);
    const none = started.map((item) => ({ ...item, status: 'pending' }));
    expect(overlayRun(GRAPH, trace({ entries, items: none }), null).item).toBe(0);
    expect(
      overlayRun(
        GRAPH,
        trace({ entries, items: started, position: { step: 'fix', item: null } }),
        null,
      ).item,
    ).toBe(1);
  });

  it('S-111 a node that never ran is not run; the nodes of a skipped batch, however deep, are skipped', () => {
    const result = overlayRun(
      GRAPH,
      trace({
        entries: [
          entry(1, 'build', 'succeeded'),
          entry(2, 'review', 'skipped'),
          entry(3, 'each', 'cancelled'),
        ],
        items: [
          { loop: 'each', index: 0, label: null, status: 'skipped' },
          { loop: 'each', index: 1, label: null, status: 'done' },
        ],
      }),
      0,
    );
    expect(stateOf(result, '$end')?.state).toBe('notRun');
    expect(stateOf(result, 'review')?.state).toBe('skipped');
    expect(stateOf(result, 'each')?.state).toBe('skipped');
    expect(stateOf(result, 'fix')?.state).toBe('skipped');
    expect(stateOf(result, 'nested')?.state).toBe('skipped');
    const other = overlayRun(GRAPH, trace({}), null);
    expect(stateOf(other, 'fix')?.state).toBe('notRun');
  });

  it('a run with no execution draws every node not run, with no edge', () => {
    const result = overlayRun(GRAPH, trace({ finished: true, succeeded: true }), null);
    expect(result.states.every((state) => state.state === 'notRun' && state.visits === 0)).toBe(
      true,
    );
    expect(result.edges).toEqual([]);
  });

  it('a run that ended is nowhere, even with a position left', () => {
    const result = overlayRun(
      GRAPH,
      trace({
        finished: true,
        position: { step: 'build', item: null },
        entries: [entry(1, 'build', 'failed')],
      }),
      null,
    );
    expect(result.current).toBeNull();
    expect(stateOf(result, 'build')?.current).toBe(false);
  });

  it('a pair of executions with no edge between them counts nothing', () => {
    const result = overlayRun(
      GRAPH,
      trace({ entries: [entry(1, 'build', 'succeeded'), entry(2, 'fix', 'succeeded')] }),
      null,
    );
    expect(result.edges).toEqual([{ edge: '$trigger>build:next', count: 1 }]);
  });
});
