import { describe, expect, it } from 'vitest';

import { WorkflowRunGraphs } from '@application/workflow';
import type {
  RunStepRecord,
  StoredRun,
  WorkflowRepository,
  WorkflowRunRepository,
} from '@application/workflow';
import { WorkflowRunNotFoundError } from '@domain/workflow';
import { graphTools } from '../../../support/workflow/graph-tools';
import { workflowText } from '../../../support/workflow/workflows';

const OLD = workflowText(`steps:
  first:
    action: notify
    message: m`);

const NEW = workflowText(`steps:
  first:
    action: notify
    message: m
    next: second
  second:
    action: wait
    for: 5m`);

function step(seq: number, name: string, more: Partial<RunStepRecord> = {}): RunStepRecord {
  return {
    seq,
    step: name,
    action: 'notify',
    item: null,
    visit: 1,
    attempt: 1,
    status: 'succeeded',
    startedAt: null,
    finishedAt: null,
    cost: null,
    session: null,
    prompt: null,
    output: null,
    error: null,
    guidance: null,
    waitingFor: null,
    ...more,
  };
}

function aRun(more: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    workflowId: 'wf-1',
    versionId: 'v-2',
    version: 2,
    origin: 'native',
    status: 'running',
    position: { step: 'second' },
    steps: [step(1, 'first'), step(2, 'second', { status: 'running' })],
    items: [],
    remediations: [],
    decisions: [],
    wait: null,
    ...more,
  } as unknown as StoredRun;
}

function graphsOf(
  run: StoredRun | null,
  sources: Record<string, string>,
  told: unknown[] = [],
): WorkflowRunGraphs {
  const runs = { read: (id: string) => Promise.resolve(run?.id === id ? run : null) };
  const workflows = {
    versionById: (id: string) =>
      Promise.resolve(sources[id] === undefined ? null : { source: sources[id] }),
  };
  const { validator, graphs } = graphTools();
  return new WorkflowRunGraphs(
    runs as unknown as WorkflowRunRepository,
    workflows as unknown as WorkflowRepository,
    validator,
    graphs,
    { overlaid: (drawn) => told.push(drawn) },
  );
}

describe('WorkflowRunGraphs — a run on the flow of its version (plan 36, B-22)', () => {
  it('S-112 a run that went on in a newer version draws that version, and says so', async () => {
    const told: unknown[] = [];
    const drawn = await graphsOf(aRun(), { 'v-1': OLD, 'v-2': NEW }, told).of('run-1', 'u-1', null);
    expect(drawn.version).toBe(2);
    expect(drawn.versions).toEqual([2]);
    expect(drawn.graph.nodes.map((node) => node.id)).toContain('second');
    expect(drawn.overlay.current).toBe('second');
    expect(drawn.overlay.states.find((state) => state.node === 'first')?.state).toBe('done');
    expect(drawn.imported).toBe(false);
    expect(told).toEqual([
      { runId: 'run-1', version: 2, status: 'running', item: null, nodes: 4, executions: 2 },
    ]);
  });

  it('S-130 an imported run is drawn by its loose version, with its states', async () => {
    const run = aRun({ origin: 'imported', workflowId: null, status: 'succeeded', position: null });
    const drawn = await graphsOf(run, { 'v-2': NEW }).of('run-1', 'u-1', null);
    expect(drawn.imported).toBe(true);
    expect(drawn.workflowId).toBeNull();
    expect(drawn.overlay.current).toBeNull();
  });

  it('S-109 an open error carries the remediations offered; a closed one, none', async () => {
    const run = aRun({
      status: 'waiting',
      steps: [
        step(1, 'first', { status: 'failed', error: { open: false, remediations: ['retry'] } }),
        step(2, 'first', {
          status: 'failed',
          error: { open: true, remediations: ['retry', 'stop'] },
        }),
        step(3, 'second', { status: 'failed', error: { open: true, remediations: 'none' } }),
      ],
      position: { step: 'first', item: 0 },
    });
    const drawn = await graphsOf(run, { 'v-2': NEW }).of('run-1', 'u-1', null);
    expect(drawn.overlay.errors).toEqual([
      { seq: 2, node: 'first', item: null, remediations: ['retry', 'stop'] },
      { seq: 3, node: 'second', item: null, remediations: [] },
    ]);
  });

  it('S-110 the batches of the run come with it, and the batch asked is the one drawn', async () => {
    const run = aRun({
      position: null,
      steps: [step(1, 'first', { item: { index: 1, value: 'b' } })],
      items: [
        { loop: 'first', index: 0, label: 'a', status: 'done' },
        { loop: 'first', index: 1, label: 'b', status: 'running' },
      ] as unknown as StoredRun['items'],
    });
    const drawn = await graphsOf(run, { 'v-2': NEW }).of('run-1', 'u-1', 1);
    expect(drawn.items).toEqual([
      { loop: 'first', index: 0, label: 'a', status: 'done' },
      { loop: 'first', index: 1, label: 'b', status: 'running' },
    ]);
    expect(drawn.overlay.item).toBe(1);
    expect(drawn.overlay.current).toBeNull();
  });

  it('S-113 somebody else’s run, one that does not exist, or one whose version is gone, is not found', async () => {
    await expect(graphsOf(aRun(), { 'v-2': NEW }).of('other', 'u-1', null)).rejects.toBeInstanceOf(
      WorkflowRunNotFoundError,
    );
    await expect(graphsOf(null, {}).of('run-1', 'u-1', null)).rejects.toBeInstanceOf(
      WorkflowRunNotFoundError,
    );
    await expect(graphsOf(aRun(), {}).of('run-1', 'u-1', null)).rejects.toBeInstanceOf(
      WorkflowRunNotFoundError,
    );
  });

  it('a position that names no step leaves the run nowhere', async () => {
    const run = aRun({ position: { item: 2 } });
    const drawn = await graphsOf(run, { 'v-2': NEW }).of('run-1', 'u-1', null);
    expect(drawn.overlay.current).toBeNull();
  });
});
