import { describe, expect, it, vi } from 'vitest';

import { WorkflowActionCatalogue, WorkflowGraphs } from '@application/workflow';
import type {
  GraphLayout,
  GraphObserver,
  GraphSettings,
  WorkflowGraphView,
  WorkflowInstallation,
} from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import {
  definitionOf,
  rawOf,
  snapshot,
  workflowText,
} from '../../../../support/workflow/workflows';

const SETTINGS: GraphSettings = { maxOpenSteps: 200, deadlineMs: 2_000 };

function installation(): WorkflowInstallation {
  const shot = snapshot();
  return {
    engines: () => shot.engines,
    defaultEngine: () => shot.defaultEngine,
    ceilings: shot.ceilings,
    home: '/home/someone',
    availability: () => ({
      actions: new Set(['session.start', 'notify', 'foreach', 'wait']),
      triggers: new Set(['manual']),
      plans: new Set([34]),
    }),
    matcher: shot.matcher,
  };
}

function observer(): GraphObserver & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    laidOut: (nodes, edges, _ms, degraded) => {
      calls.push(`laidOut ${String(nodes)} ${String(edges)} ${String(degraded)}`);
    },
    degraded: (nodes, _ms, reason) => {
      calls.push(`degraded ${String(nodes)} ${reason}`);
    },
  };
}

function graphs(
  layout: GraphLayout = new DagreGraphLayout(),
  clock: () => number = () => 0,
  watching: GraphObserver = observer(),
): WorkflowGraphs {
  const shapes = installation();
  return new WorkflowGraphs(
    new WorkflowActionCatalogue(new AjvWorkflowSchema(), shapes),
    shapes,
    layout,
    SETTINGS,
    watching,
    clock,
  );
}

function drawn(text: string, using = graphs()): WorkflowGraphView {
  return using.of({
    definition: definitionOf(text).definition,
    raw: rawOf(text),
    span: () => null,
    issues: [],
  });
}

const FLOW = workflowText(`steps:
  review:
    action: session.start
    workspace: /w
    prompt: p
    permissions: ask-human
    maxVisits: 3
    next:
      - when: { inputs.ok: { equals: true } }
        goto: done
      - goto: fix
  fix: { action: notify, message: m, next: review }
  done: { action: notify, message: ok }`);

function overlaps(view: WorkflowGraphView): string[] {
  const top = view.nodes.filter((node) => node.group === null);
  const found: string[] = [];
  top.forEach((a, index) => {
    for (const b of top.slice(index + 1)) {
      const apart =
        a.position.x + a.position.width <= b.position.x ||
        b.position.x + b.position.width <= a.position.x ||
        a.position.y + a.position.height <= b.position.y ||
        b.position.y + b.position.height <= a.position.y;
      if (!apart) {
        found.push(`${a.id}/${b.id}`);
      }
    }
  });
  return found;
}

describe('the layout of a workflow’s graph — plan 36, B-06', () => {
  it('places every node and bends every edge, with no node over another — S-20', () => {
    const view = drawn(FLOW);

    expect(view.nodes.every((node) => node.position.source === 'auto')).toBe(true);
    expect(overlaps(view)).toEqual([]);
    expect(view.edges.every((edge) => edge.points.length >= 2)).toBe(true);
    expect(view.width).toBeGreaterThan(0);
    expect(view.height).toBeGreaterThan(0);
    expect(view.layoutDegraded).toBe(false);
    expect(view.nodes.find((node) => node.id === 'review')?.capabilities).toEqual([
      'questions',
      'planApproval',
      'structuredOutput',
    ]);
  });

  it('keeps the nodes the layout block places exactly there, and computes the others — S-21', () => {
    const view = drawn(`${FLOW}\nlayout:\n  fix: { x: 900, y: 40 }\n  done: { x: 10, y: 700 }`);

    expect(view.nodes.find((node) => node.id === 'fix')?.position).toMatchObject({
      x: 900,
      y: 40,
      source: 'layout',
    });
    expect(view.nodes.find((node) => node.id === 'done')?.position).toMatchObject({
      x: 10,
      y: 700,
      source: 'layout',
    });
    expect(view.nodes.find((node) => node.id === 'review')?.position.source).toBe('auto');
  });

  it('ignores a layout entry for a step that is no more, and places the rest — S-22', () => {
    const view = drawn(`${FLOW}\nlayout:\n  gone: { x: 1, y: 2 }\n  fix: { x: "a", y: 3 }`);

    expect(view.nodes.every((node) => node.position.source === 'auto')).toBe(true);
    expect(overlaps(view)).toEqual([]);
  });

  it('is deterministic: the same graph, the same positions, in two calls and two loads — S-23', async () => {
    const first = drawn(FLOW);
    expect(drawn(FLOW)).toEqual(first);

    vi.resetModules();
    const fresh = await import('@adapter/outbound/workflow/dagre-graph-layout');
    expect(drawn(FLOW, graphs(new fresh.DagreGraphLayout()))).toEqual(first);
  });

  it('falls back to the grid past the deadline, warns, and never fails — S-24', () => {
    let now = 0;
    const watching = observer();
    const slow = graphs(
      new DagreGraphLayout(),
      () => {
        now += 2_500;
        return now;
      },
      watching,
    );
    const view = drawn(FLOW, slow);

    expect(view.layoutDegraded).toBe(true);
    expect(overlaps(view)).toEqual([]);
    expect(watching.calls).toEqual(['degraded 5 late']);

    const broken = observer();
    const failing = drawn(
      FLOW,
      graphs(
        {
          layout: () => {
            throw new Error('cycle');
          },
        },
        () => 0,
        broken,
      ),
    );
    expect(failing.layoutDegraded).toBe(true);
    expect(broken.calls).toEqual(['degraded 5 failed', 'laidOut 5 5 true']);
  });

  it('frames a group around its steps, and a graph past the ceiling closes its groups — S-12, S-15', () => {
    const grouped = workflowText(`steps:
  each:
    action: foreach
    items: [a, b]
    steps:
      one: { action: notify, message: m }
      two: { action: notify, message: m }
  after: { action: notify, message: m }`);
    const view = drawn(grouped);
    const frame = view.nodes.find((node) => node.id === 'each')?.position;
    const inside = view.nodes.find((node) => node.id === 'two')?.position;

    expect(frame).toBeDefined();
    expect(inside).toBeDefined();
    if (frame !== undefined && inside !== undefined) {
      expect(inside.x).toBeGreaterThanOrEqual(frame.x);
      expect(inside.y).toBeGreaterThanOrEqual(frame.y);
      expect(inside.x + inside.width).toBeLessThanOrEqual(frame.x + frame.width);
      expect(inside.y + inside.height).toBeLessThanOrEqual(frame.y + frame.height);
    }
    expect(view.collapsed).toBe(false);

    const tight = new WorkflowGraphs(
      new WorkflowActionCatalogue(new AjvWorkflowSchema(), installation()),
      installation(),
      new DagreGraphLayout(),
      { ...SETTINGS, maxOpenSteps: 3 },
      observer(),
      () => 0,
    );
    const closed = drawn(grouped, tight);
    expect(closed.collapsed).toBe(true);
    expect(closed.groups).toEqual([{ id: 'each', children: ['one', 'two'], collapsed: true }]);
    expect(closed.nodes.find((node) => node.id === 'each')?.position.width).toBe(220);
  });
});
