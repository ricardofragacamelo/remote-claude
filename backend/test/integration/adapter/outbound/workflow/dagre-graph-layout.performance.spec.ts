import { describe, expect, it } from 'vitest';

import { DEFAULT_GRAPH_SETTINGS } from '@application/workflow';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import {
  graphInstallation,
  graphTools,
  largeWorkflow,
} from '../../../../support/workflow/graph-tools';
import { definitionOf, rawOf } from '../../../../support/workflow/workflows';

function laidOutIn(steps: number): { ms: number; collapsed: boolean } {
  const { graphs } = graphTools({
    shapes: graphInstallation(['notify', 'foreach'], [34]),
    layout: new DagreGraphLayout(),
    settings: { ...DEFAULT_GRAPH_SETTINGS, deadlineMs: Number.POSITIVE_INFINITY },
    clock: () => performance.now(),
  });
  const text = largeWorkflow(steps);
  const started = performance.now();
  const view = graphs.of({
    definition: definitionOf(text).definition,
    raw: rawOf(text),
    span: () => null,
    issues: [],
  });
  return { ms: performance.now() - started, collapsed: view.collapsed };
}

/**
 * The ceiling of a graph drawn open and the deadline of its layout (plan 36, D-07, D-26), measured on
 * the machine that runs the suite: 200 steps — the ceiling — lay out well inside the deadline, and
 * the graph past it closes its groups (S-15).
 */
describe('the layout of a large workflow — plan 36, D-07', () => {
  it('lays out 50, 200 and 500 steps, the ceiling inside the deadline — S-15', () => {
    const measured = [50, 200, 500].map((steps) => ({ steps, ...laidOutIn(steps) }));
    process.stdout.write(
      `layout times: ${measured.map((each) => `${String(each.steps)} steps ${each.ms.toFixed(0)} ms`).join(', ')}\n`,
    );

    const ceiling = measured.find((each) => each.steps === 200);
    expect(ceiling?.collapsed).toBe(false);
    expect(ceiling?.ms ?? Infinity).toBeLessThan(DEFAULT_GRAPH_SETTINGS.deadlineMs);
    expect(measured.find((each) => each.steps === 500)?.collapsed).toBe(true);
    expect(laidOutIn(201).collapsed).toBe(true);
  });
});
