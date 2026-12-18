import {
  DEFAULT_GRAPH_SETTINGS,
  WorkflowActionCatalogue,
  WorkflowGraphs,
  WorkflowValidator,
  gridLevel,
} from '@application/workflow';
import type {
  GraphLayout,
  GraphObserver,
  GraphSettings,
  WorkflowInstallation,
} from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { FakeWorkflowMail } from './fake-workflow-mail';
import { FakeWebhookAllowlist } from './fake-webhooks';
import { snapshot, workflowText } from './workflows';

/** An installation with [actions], a manual trigger and [plans] — what a drawing needs to read a text. */
export function graphInstallation(
  actions: readonly string[] = ['session.start', 'notify', 'wait'],
  plans: readonly number[] = [],
): WorkflowInstallation {
  const shot = snapshot();
  return {
    engines: () => shot.engines,
    defaultEngine: () => shot.defaultEngine,
    ceilings: shot.ceilings,
    home: '/home/someone',
    availability: () => ({
      actions: new Set(actions),
      triggers: new Set(['manual']),
      plans: new Set(plans),
    }),
    matcher: shot.matcher,
  };
}

/** A layout that puts every box in the grid — the shape of the answer, without a library. */
export const GRID_LAYOUT: GraphLayout = { layout: (boxes) => gridLevel(boxes) };

/** How a drawing is wired: the installation, the layout, the settings and the clock. */
export interface GraphWiring {
  readonly shapes?: WorkflowInstallation;
  readonly layout?: GraphLayout;
  readonly settings?: GraphSettings;
  readonly clock?: () => number;
  readonly observer?: GraphObserver;
}

/** The validator and the graphs of plan 36, wired as the module does — by default with the grid layout. */
export function graphTools(wiring: GraphWiring = {}): {
  validator: WorkflowValidator;
  graphs: WorkflowGraphs;
} {
  const shapes = wiring.shapes ?? graphInstallation();
  const schema = new AjvWorkflowSchema();
  // The mail switched on, so an `email.send` reads as the person drew it (plan 37, B-06); the
  // address of the starter of `webhook.call` listed, so a `webhook.call` does too (F2).
  const validator = new WorkflowValidator(
    new YamlWorkflowSourceReader(),
    schema,
    shapes,
    { allowed: () => Promise.resolve(true) },
    new FakeWorkflowMail(),
    new FakeWebhookAllowlist(),
  );
  const graphs = new WorkflowGraphs(
    new WorkflowActionCatalogue(schema, shapes),
    shapes,
    wiring.layout ?? GRID_LAYOUT,
    wiring.settings ?? DEFAULT_GRAPH_SETTINGS,
    wiring.observer ?? { laidOut: () => undefined, degraded: () => undefined },
    wiring.clock ?? (() => 0),
  );
  return { validator, graphs };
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
