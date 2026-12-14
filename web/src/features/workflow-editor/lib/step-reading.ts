import { isMap, isSeq, parseDocument } from 'yaml';
import type { YAMLMap } from 'yaml';
import type { WorkflowGraph } from '@remote-claude/contracts';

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
