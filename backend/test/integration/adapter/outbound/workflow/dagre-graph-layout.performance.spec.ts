import { describe, expect, it } from 'vitest';

import {
  DEFAULT_GRAPH_SETTINGS,
  WorkflowActionCatalogue,
  WorkflowGraphs,
} from '@application/workflow';
import type { WorkflowInstallation } from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import {
  definitionOf,
  rawOf,
  snapshot,
  workflowText,
} from '../../../../support/workflow/workflows';

function installation(): WorkflowInstallation {
  const shot = snapshot();
  return {
    engines: () => shot.engines,
    defaultEngine: () => shot.defaultEngine,
    ceilings: shot.ceilings,
    home: '/home/someone',
    availability: () => ({
      actions: new Set(['notify', 'foreach']),
      triggers: new Set(['manual']),
      plans: new Set([34]),
    }),
    matcher: shot.matcher,
  };
}

/**
 * A workflow of [steps] steps the way large ones are written: groups of ten — a `foreach` whose last
 * step loops back to its first — chained one after the other.
 */
export function largeWorkflow(steps: number): string {
  const groups: string[] = [];
  for (let group = 0; group * 10 < steps; group += 1) {
    const inner = Array.from({ length: Math.min(9, steps - group * 10 - 1) }, (_, index) => {
      const name = `g${String(group)}-s${String(index)}`;
      const back = index === 8 ? `, next: g${String(group)}-s0` : '';
      const visits = index === 0 ? ', maxVisits: 3' : '';
      return `      ${name}: { action: notify, message: m${back}${visits} }`;
    });
    groups.push(
      `  g${String(group)}:\n    action: foreach\n    items: [a, b]\n    steps:\n${inner.join('\n')}`,
    );
  }
  return workflowText(`steps:\n${groups.join('\n')}`);
}

function laidOutIn(steps: number): { ms: number; collapsed: boolean } {
  const shapes = installation();
  const graphs = new WorkflowGraphs(
    new WorkflowActionCatalogue(new AjvWorkflowSchema(), shapes),
    shapes,
    new DagreGraphLayout(),
    { ...DEFAULT_GRAPH_SETTINGS, deadlineMs: Number.POSITIVE_INFINITY },
    { laidOut: () => undefined, degraded: () => undefined },
    () => performance.now(),
  );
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
