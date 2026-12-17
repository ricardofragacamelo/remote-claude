import type { WorkflowGraph, WorkflowGraphEdge, WorkflowGraphNode } from '@remote-claude/contracts';

import type { ChangeMark } from '@/features/workflow-flow';
import { everyStep, read } from './yaml-text';

/** A text and its drawing — one side of a comparison. */
export interface DrawnText {
  readonly text: string;
  readonly graph: WorkflowGraph;
}

/** What changes from a text to another, on the drawing (plan 41, B-08; D-07). */
export interface ProposalDiff {
  /** What both sides have, drawn together: the later one, and the steps it takes out where they were. */
  readonly graph: WorkflowGraph;
  readonly marks: ReadonlyMap<string, ChangeMark>;
  /** The links the later one adds. */
  readonly links: ReadonlySet<string>;
  /** The steps of each mark, in the order of the text. */
  readonly steps: Readonly<Record<ChangeMark, readonly string[]>>;
  /** The fields of the top that change — `name`, `trigger`, `limits`…, never a step. */
  readonly top: readonly string[];
  /** Nothing of the flow nor of the top changes: only spaces, quotes, comments or the order of keys. */
  readonly same: boolean;
}

/** How far a step taken out stands from the drawing when its place is taken. */
const ASIDE = 40;

/** [value] as one text, its maps in the order of their keys: what says the same reads the same. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (typeof value !== 'object' || value === null) {
    return JSON.stringify(value) ?? 'null';
  }
  const fields = value as Readonly<Record<string, unknown>>;
  const keys = Object.keys(fields).sort((one, other) => one.localeCompare(other));
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(fields[key])}`).join(',')}}`;
}

/** What a text says: its fields of the top, and each step by its name without the steps inside it. */
interface Said {
  readonly top: ReadonlyMap<string, string>;
  readonly steps: ReadonlyMap<string, string>;
}

/** The fields of the top that are no content of the workflow: its steps, and where they are drawn. */
const NOT_TOP = new Set(['steps', 'layout']);

function saidBy(text: string): Said {
  const document = read(text);
  if (document === null) {
    return { top: new Map(), steps: new Map() };
  }
  const whole = document.toJS() as Record<string, unknown>;
  return {
    top: new Map(
      Object.entries(whole)
        .filter(([key]) => !NOT_TOP.has(key))
        .map(([key, value]) => [key, canonical(value)]),
    ),
    steps: new Map(
      everyStep(document).map(({ pair, group }) => {
        const body = (pair.value?.toJS(document) ?? null) as Record<string, unknown> | null;
        const own =
          typeof body === 'object' && body !== null
            ? Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'steps'))
            : body;
        // The group a step is in is part of it: moved into another, it changed.
        return [String(pair.key.value), canonical([group, own])];
      }),
    ),
  };
}

/** What a link is, whatever its id: its ends, its kind and its condition. */
function linkKey(edge: WorkflowGraphEdge): string {
  return canonical([edge.from, edge.to, edge.kind, edge.condition]);
}

/** Whether two nodes stand on each other. */
function overlaps(a: WorkflowGraphNode['position'], b: WorkflowGraphNode['position']): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** The nodes taken out, where they were — beside the drawing when something is there now. */
function takenOut(
  gone: readonly WorkflowGraphNode[],
  kept: readonly WorkflowGraphNode[],
): WorkflowGraphNode[] {
  const ids = new Set(kept.map((node) => node.id));
  const right = Math.max(0, ...kept.map((node) => node.position.x + node.position.width));
  return gone.map((node) => {
    const taken = kept.some((each) => overlaps(each.position, node.position));
    return {
      ...node,
      // Its group may be gone too: out of it, the step is drawn at the top.
      group: node.group !== null && ids.has(node.group) ? node.group : null,
      position: taken ? { ...node.position, x: right + ASIDE } : node.position,
    };
  });
}

/**
 * What a proposal changes, for the drawing (plan 41, B-08; D-07): by the **name** of each step and by
 * what it says — never by how it is written. A step renamed is one taken out and one added. Pure, and
 * of any two texts: the comparison of two versions reads it too (plan 42).
 */
export function proposalDiff(before: DrawnText, after: DrawnText): ProposalDiff {
  const [was, is] = [saidBy(before.text), saidBy(after.text)];
  const steps = {
    added: [...is.steps.keys()].filter((name) => !was.steps.has(name)),
    removed: [...was.steps.keys()].filter((name) => !is.steps.has(name)),
    changed: [...is.steps].flatMap(([name, body]) =>
      was.steps.has(name) && was.steps.get(name) !== body ? [name] : [],
    ),
  };
  const marks = new Map<string, ChangeMark>(
    (['added', 'removed', 'changed'] as const).flatMap((mark) =>
      steps[mark].map((name) => [name, mark] as const),
    ),
  );
  const known = new Set(before.graph.edges.map(linkKey));
  const links = new Set(
    after.graph.edges.filter((edge) => !known.has(linkKey(edge))).map((edge) => edge.id),
  );
  const top = [...new Set([...was.top.keys(), ...is.top.keys()])].filter(
    (field) => was.top.get(field) !== is.top.get(field),
  );
  const gone = before.graph.nodes.filter((node) => marks.get(node.id) === 'removed');
  return {
    graph: {
      ...after.graph,
      nodes: [...after.graph.nodes, ...takenOut(gone, after.graph.nodes)],
    },
    marks,
    links,
    steps,
    top,
    same: marks.size === 0 && top.length === 0,
  };
}
