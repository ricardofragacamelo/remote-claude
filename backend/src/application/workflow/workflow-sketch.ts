import type { IssuePath, WorkflowIssue } from '@domain/workflow';
import { starterOf } from './action-starters';

/** A map read from YAML. */
type Node = Record<string, unknown>;

/** The certain correction of a problem (plan 39, D-18): an operation on the text. */
export interface IssueFix {
  readonly kind: 'addField' | 'removeField' | 'setFormat' | 'insertStep' | 'removeStep';
  /** The map that holds the field, as a dotted path; empty for the top. */
  readonly path: string;
  readonly field: string;
  /** The value to write, in YAML; `null` to remove. */
  readonly value: string | null;
}

/** The format a text of ours says it is — what `setFormat` writes. */
export const CURRENT_FORMAT = 'remote-claude/workflow@1';

/** What a field missing at the top is born with — only those whose value is certain. */
const TOP_DEFAULTS: Readonly<Record<string, string>> = {
  name: '"New workflow"',
  trigger: '{ on: manual }',
  format: CURRENT_FORMAT,
};

/** The fields of a broken step the sketch keeps from the text: what draws its place in the flow. */
const KEPT = ['next', 'steps'] as const;

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The value at [path] in [root], or `undefined`. */
function at(root: unknown, path: IssuePath): unknown {
  let here: unknown = root;
  for (const part of path) {
    if (!isNode(here) && !Array.isArray(here)) {
      return undefined;
    }
    here = (here as Record<string | number, unknown>)[part];
  }
  return here;
}

/**
 * The path of the step an issue is in — `steps.a`, or `steps.a.steps.b` inside a group —, or `null`
 * for an issue of the top. The deepest step wins: an issue of a child is the child's.
 */
export function stepPathOf(path: IssuePath): IssuePath | null {
  let found: IssuePath | null = null;
  for (let index = 0; index + 1 < path.length; index += 1) {
    if (path[index] === 'steps' && typeof path[index + 1] === 'string') {
      const prefix = path.slice(0, index + 2);
      // A step's own path alternates `steps`/name from the top: anything else is a field's value.
      if (
        prefix.every((part, at) => (at % 2 === 0 ? part === 'steps' : typeof part === 'string'))
      ) {
        found = prefix;
      }
    }
  }
  return found;
}

/** The YAML text of [field] in the starter of [action]: a scalar, or the block under it. */
export function starterField(action: unknown, field: string): string | null {
  const starter = typeof action === 'string' ? starterOf(action) : null;
  if (starter === null) {
    return null;
  }
  const lines = starter.split('\n');
  const index = lines.findIndex((line) => line.startsWith(`${field}:`));
  if (index === -1) {
    return null;
  }
  const inline = (lines[index] as string).slice(field.length + 1).trim();
  const block: string[] = [];
  for (const line of lines.slice(index + 1)) {
    if (!line.startsWith('  ')) {
      break;
    }
    block.push(line.slice(2));
  }
  return block.length === 0 ? inline : block.join('\n');
}

/** The dotted text of a path — the way the contract names the map of a fix. */
function dotted(path: IssuePath): string {
  return path.map(String).join('.');
}

/**
 * The certain correction of [issue] in the text [raw] (plan 39, B-05; D-18) — or `null`: a field
 * missing that the starter of the step's action, or the defaults of the top, carry; a field the format
 * does not know; a format that is not ours. Nothing is guessed.
 */
export function fixOf(issue: WorkflowIssue, raw: Node | null): IssueFix | null {
  const field = issue.params['field'];
  if (issue.messageKey === 'workflow.error.unknownField' && typeof field === 'string') {
    return { kind: 'removeField', path: dotted(issue.path.slice(0, -1)), field, value: null };
  }
  if (issue.messageKey === 'workflow.error.unknownFormat') {
    return { kind: 'setFormat', path: '', field: 'format', value: CURRENT_FORMAT };
  }
  if (issue.messageKey !== 'workflow.error.missingField' || typeof field !== 'string') {
    return null;
  }
  if (issue.path.length === 0) {
    const value = TOP_DEFAULTS[field];
    return value === undefined ? null : { kind: 'addField', path: '', field, value };
  }
  const step = at(raw, issue.path);
  const value = isNode(step) ? starterField(step['action'], field) : null;
  return value === null ? null : { kind: 'addField', path: dotted(issue.path), field, value };
}

/** A step's body born from its action's starter, keeping its action and its place in the flow. */
function stubOf(step: unknown, readStarter: (action: string) => Node | null): Node | null {
  const action = isNode(step) ? step['action'] : undefined;
  const body = typeof action === 'string' ? readStarter(action) : null;
  if (body === null || !isNode(step)) {
    return null;
  }
  const kept = Object.fromEntries(
    KEPT.filter((name) => step[name] !== undefined).map((name) => [name, step[name]]),
  );
  return { ...body, action, ...kept };
}

/** What the sketch writes at the top for a field that is missing there. */
const SKETCH_TOP: Readonly<Record<string, unknown>> = {
  trigger: { on: 'manual' },
  name: 'Sketch',
};

/** Whether [issue] says something of the top's own field [field] — missing, or unknown there. */
function topField(issue: WorkflowIssue): string | null {
  const field = issue.params['field'];
  return typeof field === 'string' && issue.path.length <= 1 ? field : null;
}

/** [raw] with the top made drawable: the defaults of what is missing, the unknown fields gone. */
function sketchTop(raw: Node, issues: readonly WorkflowIssue[]): Node {
  const top: Node = { ...raw };
  for (const issue of issues) {
    const field = topField(issue);
    if (field !== null && issue.messageKey === 'workflow.error.unknownField') {
      delete top[field];
    } else if (field !== null && issue.path.length === 0 && field in SKETCH_TOP) {
      top[field] = SKETCH_TOP[field];
    }
  }
  if (issues.some((issue) => issue.path[0] === 'layout')) {
    delete top['layout'];
  }
  if (issues.some((issue) => issue.path[0] === 'trigger')) {
    top['trigger'] = SKETCH_TOP['trigger'];
  }
  return top;
}

/** A deep copy of a parsed YAML value — the sketch never touches the text's own structure. */
function copy<T>(value: T): T {
  return structuredClone(value);
}

/**
 * The sketch of a text that does not pass the schema (plan 39, B-05; D-08): each broken step's body
 * is its action's starter, keeping its name, its action, its `next` and its steps; the top gets the
 * defaults of what is missing. What it returns is only drawn — never saved, never validated as the
 * text. `null` when a broken step has no action to be born from.
 */
export function sketchOf(
  raw: Node,
  issues: readonly WorkflowIssue[],
  readStarter: (action: string) => Node | null,
): Node | null {
  const sketch = copy(sketchTop(raw, issues));
  const broken = new Map<string, IssuePath>();
  for (const issue of issues) {
    const path = stepPathOf(issue.path);
    if (path !== null) {
      broken.set(dotted(path), path);
    }
  }
  // The deepest first: a group's own stub keeps the children already sketched.
  const paths = [...broken.values()].sort((a, b) => b.length - a.length);
  for (const path of paths) {
    const parent = at(sketch, path.slice(0, -1));
    const name = path.at(-1) as string;
    if (!isNode(parent)) {
      return null;
    }
    const stub = stubOf(parent[name], readStarter);
    if (stub === null) {
      return null;
    }
    parent[name] = stub;
  }
  return sketch;
}
