import { isMap, isSeq, parseDocument } from 'yaml';
import type { YAMLMap } from 'yaml';
import type { WorkflowAction, WorkflowGraph, WorkflowGraphNode } from '@remote-claude/contracts';

/** One way out of a step, as the form lists it: a branch with its condition, or the `next`. */
export interface StepExit {
  readonly to: string;
  /** Its place in the list of branches; `null` for a lone `next`. */
  readonly branch: number | null;
  readonly when: Readonly<Record<string, unknown>> | null;
}

/** A step as the form reads it from the text. */
export interface StepReading {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly exits: readonly StepExit[];
}

function stepsOf(map: unknown): YAMLMap | null {
  const steps = isMap(map) ? map.get('steps', true) : null;
  return isMap(steps) ? steps : null;
}

function findStep(list: YAMLMap | null, name: string): YAMLMap | null {
  for (const pair of list?.items ?? []) {
    if ((pair.key as { value?: unknown }).value === name && isMap(pair.value)) {
      return pair.value;
    }
    const inner = findStep(stepsOf(pair.value), name);
    if (inner !== null) {
      return inner;
    }
  }
  return null;
}

function exitsOf(next: unknown): StepExit[] {
  if (isSeq(next)) {
    return next.items.flatMap((item, branch) => {
      const entry = isMap(item) ? (item.toJSON() as Record<string, unknown>) : {};
      const when = entry['when'];
      return typeof entry['goto'] === 'string'
        ? [
            {
              to: entry['goto'],
              branch,
              when:
                typeof when === 'object' && when !== null
                  ? (when as Record<string, unknown>)
                  : null,
            },
          ]
        : [];
    });
  }
  const to = (next as { value?: unknown } | null)?.value;
  return typeof to === 'string' ? [{ to, branch: null, when: null }] : [];
}

/** The fields and the ways out of step [name] as the text writes them — `null` when it is not there. */
export function readStep(text: string, name: string): StepReading | null {
  const document = parseDocument(text);
  if (document.errors.length > 0) {
    return null;
  }
  const step = findStep(stepsOf(document.contents), name);
  return step === null
    ? null
    : { fields: step.toJSON() as Record<string, unknown>, exits: exitsOf(step.get('next', true)) };
}

/** The inputs a text declares, by name. */
export function inputNames(text: string): readonly string[] {
  const document = parseDocument(text);
  const inputs = isMap(document.contents) ? document.contents.get('inputs', true) : null;
  return isMap(inputs)
    ? inputs.items.map((pair) => String((pair.key as { value?: unknown }).value))
    : [];
}

/** The `description` at the top of a text — `null` when it has none, or does not read (plan 41, B-15). */
export function descriptionOf(text: string): string | null {
  const document = parseDocument(text);
  const description = isMap(document.contents) ? document.contents.get('description') : null;
  return typeof description === 'string' ? description : null;
}

/**
 * The steps that run before [id] in some run — every node an edge leads from, however far, loops
 * left out: what a template of the step may read (S-72).
 */
export function stepsBefore(graph: WorkflowGraph, id: string): readonly string[] {
  const seen = new Set<string>();
  const queue = [id];
  while (queue.length > 0) {
    const node = queue.shift() as string;
    for (const edge of graph.edges) {
      if (edge.to === node && edge.kind !== 'loopBack' && !seen.has(edge.from)) {
        seen.add(edge.from);
        queue.push(edge.from);
      }
    }
  }
  return graph.nodes
    .filter((node) => seen.has(node.id) && !node.id.startsWith('$'))
    .map((node) => node.id);
}

/** The kinds a node may be drawn as — what the `node` of an action of the catalogue names. */
const NODE_KINDS: ReadonlySet<string> = new Set([
  'session',
  'human',
  'notify',
  'wait',
  'check',
  'run',
  'answer',
  'group',
]);

/**
 * Step [id] as the text writes it, for a step the drawing does not have yet (plan 36, B-15): one
 * just added from the palette, its required fields still empty, keeps the text out of the format —
 * and so out of the drawing — until its form fills them. `null` when the text has no such step.
 */
export function nodeOfText(
  text: string,
  id: string,
  actions: readonly WorkflowAction[],
): WorkflowGraphNode | null {
  const reading = readStep(text, id);
  if (reading === null) {
    return null;
  }
  const action = typeof reading.fields['action'] === 'string' ? reading.fields['action'] : null;
  const kind = actions.find((entry) => entry.action === action)?.node ?? 'step';
  return {
    id,
    name: id,
    kind: (NODE_KINDS.has(kind) ? kind : 'step') as WorkflowGraphNode['kind'],
    action,
    group: null,
    params: {},
    capabilities: [],
    position: { x: 0, y: 0, width: 0, height: 0, source: 'auto' },
    errors: [],
    lines: null,
    unreachable: false,
  };
}

/** The steps of [graph], in its order — never the trigger, the end nor a failure (plan 42, B-11). */
export function stepIds(graph: WorkflowGraph): readonly string[] {
  return graph.nodes.filter((node) => !node.id.startsWith('$')).map((node) => node.id);
}

/** How many lines [node] takes — what "innermost" compares. */
function heightOf(lines: { readonly start: number; readonly end: number }): number {
  return lines.end - lines.start;
}

/**
 * The innermost step whose lines hold [line] — the step a cursor there is in (plan 42, B-10) —, or
 * `null` outside every step.
 */
export function stepAtLine(graph: WorkflowGraph, line: number): string | null {
  let best: { readonly id: string; readonly height: number } | null = null;
  for (const node of graph.nodes) {
    const lines = node.lines;
    if (node.id.startsWith('$') || lines === null || line < lines.start || line > lines.end) {
      continue;
    }
    if (best === null || heightOf(lines) < best.height) {
      best = { id: node.id, height: heightOf(lines) };
    }
  }
  return best?.id ?? null;
}

/** A drawing with nothing in it — a text that never read. */
export const EMPTY_GRAPH: WorkflowGraph = {
  nodes: [],
  edges: [],
  groups: [],
  width: 0,
  height: 0,
  layoutDegraded: false,
  collapsed: false,
};
