import { describe, expect, it } from 'vitest';

import { DEFAULT_GRAPH_SETTINGS, WorkflowRunGraphs } from '@application/workflow';
import type { StoredRun, WorkflowRepository, WorkflowRunRepository } from '@application/workflow';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import {
  graphInstallation,
  graphTools,
  largeWorkflow,
} from '../../../support/workflow/graph-tools';

/** The time `GET /workflow-runs/:id/graph` may spend drawing — the layout's deadline and as much again. */
const BUDGET_MS = DEFAULT_GRAPH_SETTINGS.deadlineMs * 2;

/** A run of the large workflow that went through [executions] steps, over two batches of each group. */
function longRun(executions: number): StoredRun {
  const steps = Array.from({ length: executions }, (_, seq) => {
    const group = Math.floor(seq / 18) % 20;
    const index = seq % 9;
    return {
      seq,
      step: `g${String(group)}-s${String(index)}`,
      item: { index: Math.floor(seq / 9) % 2, value: 'a' },
      status: 'succeeded',
      waitingFor: null,
      error: null,
    };
  });
  return {
    id: 'run-long',
    workflowId: 'wf',
    versionId: 'v',
    version: 1,
    origin: 'native',
    status: 'running',
    position: { step: 'g0-s0', item: 1 },
    steps,
    items: [
      { loop: 'g0', index: 0, label: 'a', status: 'done' },
      { loop: 'g0', index: 1, label: 'b', status: 'running' },
    ],
  } as unknown as StoredRun;
}

/** How long drawing a run of [executions] executions on the 200-step flow takes, and what it drew. */
async function drawLong(executions: number) {
  const { validator, graphs } = graphTools({
    shapes: graphInstallation(['notify', 'foreach'], [34]),
    layout: new DagreGraphLayout(),
    clock: () => performance.now(),
  });
  const run = longRun(executions);
  const drawings = new WorkflowRunGraphs(
    { read: () => Promise.resolve(run) } as unknown as WorkflowRunRepository,
    {
      versionById: () => Promise.resolve({ source: largeWorkflow(200) }),
    } as unknown as WorkflowRepository,
    validator,
    graphs,
    { overlaid: () => undefined },
  );
  const started = performance.now();
  const drawn = await drawings.of('run-long', 'u', null);
  return { executions, ms: performance.now() - started, drawn };
}

/**
 * A run with hundreds of executions drawn on the largest flow drawn open (plan 36, S-114): read,
 * laid out and overlaid inside the budget of the endpoint, on the machine that runs the suite.
 */
describe('the flow of a long run — plan 36, S-114', () => {
  it('draws 200 steps with 500 and 2000 executions inside the budget', async () => {
    const measured = [await drawLong(500), await drawLong(2_000)];
    process.stdout.write(
      `run graph times: ${measured.map((each) => `${String(each.executions)} executions ${each.ms.toFixed(0)} ms`).join(', ')}\n`,
    );
    for (const each of measured) {
      expect(each.ms).toBeLessThan(BUDGET_MS);
      expect(each.drawn.graph.collapsed).toBe(false);
      expect(each.drawn.overlay.item).toBe(1);
      expect(each.drawn.overlay.states.some((state) => state.visits > 0)).toBe(true);
    }
  });
});
