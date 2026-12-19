import { isMap, isScalar, isSeq, parse, visit } from 'yaml';
import type { WorkflowIssueFix } from '@remote-claude/contracts';
import type { Document, Node, Pair, Scalar, YAMLMap, YAMLSeq } from 'yaml';

import {
  applyEdits,
  blockOf,
  checkName,
  columnOf,
  contentEnd,
  endOf,
  everyStep,
  fieldEdits,
  findStep,
  flowRemoval,
  inline,
  insertionPoint,
  layoutEntry,
  leadAt,
  lineStart,
  listOf,
  nextLine,
  pairOf,
  read,
  refused,
  startOf,
  stepBlock,
  stepMapNamed,
  targetNodes,
} from './yaml-text';
import { freeName, inTurn, layoutEntryRemoval, named } from './yaml-text';
import type { Edit, OperationResult } from './yaml-text';
import {
  duplicate,
  insertBetween,
  layoutField,
  noteGesture,
  paste,
  removeSteps,
  wrap,
} from './document-gestures';
import type { GestureOperation } from './document-gestures';

export { STEP_NAME, inline } from './yaml-text';
export type { OperationResult, Refusal } from './yaml-text';

/**
 * The gestures of the canvas as edits of the text (plan 36, B-11; D-01): every one is a pure function
 * `(text, operation) → text` that changes **only** the lines it is about — comments, quotes, block
 * strings and order outside them come back byte for byte (R-02). The `yaml` library is used to find
 * where things are, never to write the document back.
 */

/** What the editor asks of the text. */
export type DocumentOperation =
  | {
      readonly kind: 'addStep';
      readonly name: string;
      readonly action: string;
      /** The step it goes after — `null` puts it first. */
      readonly after: string | null;
      /** The group it goes into — `null` at the top. */
      readonly group?: string | null;
      readonly fields?: Readonly<Record<string, unknown>>;
    }
  | { readonly kind: 'removeStep'; readonly name: string }
  | { readonly kind: 'rename'; readonly from: string; readonly to: string }
  | {
      readonly kind: 'setField';
      readonly step: string;
      readonly field: string;
      /** `undefined` takes the field out. */
      readonly value: unknown;
    }
  | {
      readonly kind: 'link';
      readonly from: string;
      readonly to: string;
      /** The place of the new branch in the list; past the otherwise is refused (S-79). */
      readonly at?: number;
    }
  | { readonly kind: 'unlink'; readonly from: string; readonly to: string }
  | {
      readonly kind: 'setCondition';
      readonly step: string;
      readonly branch: number;
      readonly when: Readonly<Record<string, unknown>>;
    }
  | {
      readonly kind: 'position';
      readonly node: string;
      readonly x: number;
      readonly y: number;
    }
  /** Several nodes placed at once — one edit, one undo (plan 40, S-43). */
  | {
      readonly kind: 'positions';
      readonly moves: readonly { readonly node: string; readonly x: number; readonly y: number }[];
    }
  | { readonly kind: 'clearLayout' }
  /** The certain correction of a problem, as the backend sent it (plan 39, D-18). */
  | { readonly kind: 'fix'; readonly fix: WorkflowIssueFix }
  /** Every correction at once — one edit, one undo (plan 39, S-74). */
  | { readonly kind: 'fixAll'; readonly fixes: readonly WorkflowIssueFix[] }
  | {
      readonly kind: 'moveInto';
      readonly name: string;
      readonly group: string | null;
    }
  /** A field of the top of the text — the mode Configuration (plan 40, B-14); `undefined` takes it out. */
  | { readonly kind: 'setTopField'; readonly field: string; readonly value: unknown }
  /** The gestures of plan 40 (B-07…B-13). */
  | GestureOperation;

function addStep(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'addStep' }>,
): OperationResult {
  return named(document, op.name, () => addNamedStep(text, document, op));
}

/** A step added once its name is one it can take. */
function addNamedStep(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'addStep' }>,
): OperationResult {
  const list = listOf(document, op.group ?? null);
  if (list === null || list.items.length === 0) {
    return firstStep(text, document, op);
  }
  const at = insertionPoint(text, list, op.after);
  if (at === null) {
    return refused('notFound');
  }
  const indent = ' '.repeat(columnOf(text, startOf((list.items[0] as Pair).key)));
  const block = stepBlock(indent, op.name, op.action, op.fields ?? {});
  return applyEdits(text, [{ start: at, end: at, text: `${leadAt(text, at)}${block}` }]);
}

/** The first step of a workflow with none — the `steps` written when it is not (S-56). */
function firstStep(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'addStep' }>,
): OperationResult {
  if ((op.group ?? null) !== null) {
    return refused('notFound');
  }
  const root = document.contents as YAMLMap;
  const block = stepBlock('  ', op.name, op.action, op.fields ?? {});
  const steps = pairOf(root, 'steps');
  if (steps !== null) {
    return applyEdits(text, [stepsFilled(steps, block)]);
  }
  const layout = pairOf(root, 'layout');
  const at = layout === null ? text.length : lineStart(text, startOf(layout.key));
  return applyEdits(text, [{ start: at, end: at, text: `${leadAt(text, at)}steps:\n${block}` }]);
}

/** A `steps` with no step — empty, or something else — given [block] as its value. */
function stepsFilled(steps: Pair, block: string): Edit {
  const written = `\n${block.trimEnd()}`;
  if (steps.value === null) {
    const at = endOf(steps.key) + 1;
    return { start: at, end: at, text: written };
  }
  return {
    start: startOf(steps.value),
    end: endOf(steps.value),
    text: written,
  };
}

/** The steps that name [name] as where to go — what removing it asks to confirm (S-53). */
export function referencesTo(text: string, name: string): readonly string[] {
  const document = read(text);
  if (document === null) {
    return [];
  }
  return everyStep(document)
    .filter(
      (step) =>
        step.pair.key.value !== name &&
        targetNodes(step.pair.value).some((node) => node.value === name),
    )
    .map((step) => String(step.pair.key.value));
}

function removeStep(text: string, document: Document, name: string): OperationResult {
  const found = findStep(document, name);
  if (found === null) {
    return refused('notFound');
  }
  const edits: Edit[] = [
    found.list.flow === true
      ? flowRemoval(found.list, found.pair)
      : { ...blockOf(text, found.pair), text: '' },
  ];
  edits.push(...layoutEntryRemoval(text, document, name));
  return applyEdits(text, edits);
}

/** Every scalar of the text — keys and values — with its source, for a rename to find its name in. */
function scalars(document: Document): Scalar[] {
  const found: Scalar[] = [];
  visit(document, {
    Scalar(_, node) {
      found.push(node);
    },
  });
  return found;
}

/** Renames a step and every place that names it, in one edit (D-10, S-51). */
function rename(text: string, document: Document, from: string, to: string): OperationResult {
  if (from === to) {
    return { kind: 'unchanged' };
  }
  const problem = checkName(document, to);
  if (problem !== null) {
    return refused(problem);
  }
  const step = findStep(document, from);
  if (step === null) {
    return refused('notFound');
  }
  const edits = new Map<number, Edit>();
  const named = [step.pair, layoutEntry(document, from)].flatMap((pair) =>
    pair === null ? [] : [{ start: startOf(pair.key), end: endOf(pair.key), text: to }],
  );
  const targets = everyStep(document).flatMap((found) => targetEdits(found.pair.value, from, to));
  for (const edit of [...named, ...targets, ...templateEdits(text, document, from, to)]) {
    // A scalar both names the step and holds a template only once: the first edit of it stands.
    if (!edits.has(edit.start)) {
      edits.set(edit.start, edit);
    }
  }
  return applyEdits(text, [...edits.values()]);
}

/** The scalars that name the step in a template — `steps.<from>.output…` — written for [to]. */
function templateEdits(text: string, document: Document, from: string, to: string): Edit[] {
  const template = new RegExp(`steps\\.${from.replaceAll('-', '\\-')}(?=[.\\s}'"]|$)`, 'g');
  return scalars(document).flatMap((scalar) => {
    const start = startOf(scalar);
    const source = text.slice(start, endOf(scalar));
    const written = source.replace(template, `steps.${to}`);
    return written === source ? [] : [{ start, end: endOf(scalar), text: written }];
  });
}

/** The scalars of a step's `next`, branches, `onError` and `onExhausted` that name [from]. */
function targetEdits(step: Node | null, from: string, to: string): Edit[] {
  return targetNodes(step)
    .filter((node) => node.value === from)
    .map((node) => ({ start: startOf(node), end: endOf(node), text: to }));
}

function setField(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'setField' }>,
): OperationResult {
  const map = stepMapNamed(document, op.step);
  if (map === null) {
    return refused('notFound');
  }
  return applyEdits(text, fieldEdits(text, map, op.field, op.value));
}

/** The index of the otherwise of a list of branches — the one with no `when` —, or -1. */
function otherwiseOf(list: YAMLSeq): number {
  return list.items.findIndex((item) => isMap(item) && !item.has('when'));
}

/** Links [from] to [to]: a `next`, or a new branch before the otherwise (S-50, S-79). */
function link(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'link' }>,
): OperationResult {
  const map = stepMapNamed(document, op.from);
  if (map === null || findStep(document, op.to) === null) {
    return refused('notFound');
  }
  if (op.from === op.to && !map.has('maxVisits')) {
    return refused('needsMaxVisits');
  }
  const next = map.get('next', true);
  if (next === undefined || next === null) {
    return applyEdits(text, fieldEdits(text, map, 'next', op.to));
  }
  return isSeq(next) ? branchInto(text, next, op) : redirect(text, next as Node, op.to);
}

/** A single way out turned into two branches: [to] first, the way it had after it. */
function redirect(text: string, next: Node, to: string): OperationResult {
  if (isScalar(next) && next.value === to) {
    return { kind: 'unchanged' };
  }
  const previous = isScalar(next) ? { goto: next.value } : (next as YAMLMap).toJSON();
  return applyEdits(text, [
    {
      start: startOf(next),
      end: contentEnd(text, next),
      text: inline([{ when: {}, goto: to }, previous]),
    },
  ]);
}

function branchInto(
  text: string,
  list: YAMLSeq,
  op: Extract<DocumentOperation, { kind: 'link' }>,
): OperationResult {
  if (list.items.some((item) => isMap(item) && item.get('goto') === op.to)) {
    return { kind: 'unchanged' };
  }
  const otherwise = otherwiseOf(list);
  const limit = otherwise === -1 ? list.items.length : otherwise;
  const at = op.at ?? limit;
  if (at > limit) {
    return refused('afterOtherwise');
  }
  const branch = { when: {}, goto: op.to };
  if (list.flow === true || at >= list.items.length) {
    return insertFlowItem(text, list, at, branch);
  }
  const target = list.items[at] as Node;
  const dash = text.lastIndexOf('-', startOf(target));
  const indent = ' '.repeat(columnOf(text, dash));
  const start = lineStart(text, dash);
  return applyEdits(text, [
    {
      start,
      end: start,
      text: `${indent}- when: {}\n${indent}  goto: ${inline(op.to)}\n`,
    },
  ]);
}

function insertFlowItem(text: string, list: YAMLSeq, at: number, item: unknown): OperationResult {
  if (list.flow !== true) {
    const last = list.items.at(-1) as Node;
    const dash = text.lastIndexOf('-', startOf(last));
    const indent = ' '.repeat(columnOf(text, dash));
    const end = nextLine(text, Math.max(endOf(last) - 1, 0));
    return applyEdits(text, [
      {
        start: end,
        end,
        text: `${indent}- when: {}\n${indent}  goto: ${inline((item as { goto: string }).goto)}\n`,
      },
    ]);
  }
  if (at < list.items.length) {
    const start = startOf(list.items[at]);
    return applyEdits(text, [{ start, end: start, text: `${inline(item)}, ` }]);
  }
  const close = text.lastIndexOf(']', endOf(list));
  return applyEdits(text, [{ start: close, end: close, text: `, ${inline(item)}` }]);
}

/** Unlinks [from] from [to]: the only way out back to the omitted `next` (S-80), a branch out of the list. */
function unlink(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'unlink' }>,
): OperationResult {
  const map = stepMapNamed(document, op.from);
  if (map === null) {
    return refused('notFound');
  }
  const next = map.get('next', true);
  if (isScalar(next) && next.value === op.to) {
    return applyEdits(text, fieldEdits(text, map, 'next', undefined));
  }
  const branches = isSeq(next) ? branchRemoval(text, map, next, op.to) : null;
  return branches === null ? fallbackRemoval(text, map, op.to) : applyEdits(text, branches);
}

/** The branches to [to] taken out of a list — `null` when none goes there. */
function branchRemoval(text: string, map: YAMLMap, next: YAMLSeq, to: string): Edit[] | null {
  const kept = next.items.filter((item) => !(isMap(item) && item.get('goto') === to));
  if (kept.length === next.items.length) {
    return null;
  }
  if (kept.length === 0) {
    return fieldEdits(text, map, 'next', undefined);
  }
  const remaining = kept.map((item) => (item as YAMLMap).toJSON() as Record<string, unknown>);
  return [
    {
      start: startOf(next),
      end: contentEnd(text, next),
      text: inline(collapsed(remaining)),
    },
  ];
}

/** What branches left with one way and no condition are written as: that way alone. */
function collapsed(remaining: readonly Record<string, unknown>[]): unknown {
  const lone =
    remaining.length === 1 && remaining[0]?.['when'] === undefined ? remaining[0] : undefined;
  return lone === undefined ? remaining : (lone['goto'] ?? { fail: lone['fail'] });
}

/** The `onError` or `onExhausted` that goes to [to], taken out — or nothing to change. */
function fallbackRemoval(text: string, map: YAMLMap, to: string): OperationResult {
  for (const key of ['onError', 'onExhausted']) {
    const fallback = map.get(key, true);
    if (isMap(fallback) && fallback.get('goto') === to) {
      return applyEdits(text, fieldEdits(text, map, key, undefined));
    }
  }
  return { kind: 'unchanged' };
}

function setCondition(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'setCondition' }>,
): OperationResult {
  const map = stepMapNamed(document, op.step);
  const next = map?.get('next', true);
  const branch = isSeq(next) ? next.items[op.branch] : undefined;
  if (!isMap(branch)) {
    return refused('notFound');
  }
  return applyEdits(text, fieldEdits(text, branch, 'when', op.when));
}

/** Writes where a node is in the `layout` block — made at the end of the text when there is none (S-55). */
function position(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'position' }>,
): OperationResult {
  // A `layout` that is no map — empty, or written by hand as something else — is written over.
  return layoutField(text, document, op.node, { x: Math.round(op.x), y: Math.round(op.y) });
}

/** Every node of [moves] placed, one after the other on the text each leaves — one result. */
function positions(
  text: string,
  op: Extract<DocumentOperation, { kind: 'positions' }>,
): OperationResult {
  return inTurn(
    text,
    op.moves,
    (current, document, move) => position(current, document, { kind: 'position', ...move }),
    true,
  );
}

function clearLayout(text: string, document: Document): OperationResult {
  const pair = pairOf(document.contents as YAMLMap, 'layout');
  return pair === null
    ? { kind: 'unchanged' }
    : applyEdits(text, [{ ...blockOf(text, pair), text: '' }]);
}

/** Moves a step into a group — or out to the top —, its lines indented for where they land (S-54). */
function moveInto(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'moveInto' }>,
): OperationResult {
  const found = findStep(document, op.name);
  const target = listOf(document, op.group);
  if (
    found === null ||
    target === null ||
    found.list.flow === true ||
    target.flow === true ||
    op.group === op.name
  ) {
    return refused('notFound');
  }
  if (found.list === target) {
    return { kind: 'unchanged' };
  }
  const block = blockOf(text, found.pair);
  const from = columnOf(text, startOf(found.pair.key));
  const to = columnOf(text, startOf((target.items[0] as Pair).key));
  const lines = text
    .slice(block.start, block.end)
    .split('\n')
    .map((line) =>
      line === ''
        ? line
        : to > from
          ? ' '.repeat(to - from) + line
          : line.slice(Math.min(from - to, line.length - line.trimStart().length)),
    );
  const moved = lines.join('\n');
  const last = target.items.at(-1) as Pair;
  const at = blockOf(text, last).end;
  return applyEdits(text, [
    { start: block.start, end: block.end, text: '' },
    { start: at, end: at, text: moved.endsWith('\n') ? moved : `${moved}\n` },
  ]);
}

/** One operation, on the text read. */
type Operation<K extends DocumentOperation['kind']> = (
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: K }>,
) => OperationResult;

/** The map a fix names by its dotted path from the top — `steps.ask` —, or `null` when it is gone. */
function mapAt(document: Document, path: string): YAMLMap | null {
  let here: unknown = document.contents;
  for (const key of path === '' ? [] : path.split('.')) {
    here = isMap(here) ? here.get(key, true) : null;
  }
  return isMap(here) ? here : null;
}

/** The kinds of correction this build applies; another one is left alone (plan 39, S-08). */
const FIX_KINDS: ReadonlySet<string> = new Set(['addField', 'removeField', 'setFormat']);

/** The group a map of steps at [path] belongs to — `null` for the top's (`steps`, `steps.each.steps`). */
function groupOfPath(path: string): string | null {
  const parts = path.split('.');
  return parts.length >= 3 ? (parts.at(-2) ?? null) : null;
}

/**
 * A step a correction adds at the end of the list at [fix.path] (plan 42, B-14): its body the YAML the
 * correction carries — a `session.close` of a session left open.
 */
function insertFixStep(text: string, document: Document, fix: WorkflowIssueFix): OperationResult {
  const list = mapAt(document, fix.path);
  const body: unknown = fix.value === null ? null : parse(fix.value);
  if (list === null || typeof body !== 'object' || body === null) {
    return refused('notFound');
  }
  const { action, ...fields } = body as Record<string, unknown>;
  const last = list.items.at(-1)?.key;
  return addStep(text, document, {
    kind: 'addStep',
    name: fix.field,
    action: String(action),
    after: last === undefined ? null : String((last as { value?: unknown }).value ?? last),
    group: groupOfPath(fix.path),
    fields,
  });
}

/** [fix] applied to [text]: the field added with the value, taken out, or the format set. */
function applyFix(text: string, document: Document, fix: WorkflowIssueFix): OperationResult {
  if (fix.kind === 'removeStep') {
    return removeStep(text, document, fix.field);
  }
  if (fix.kind === 'insertStep') {
    return insertFixStep(text, document, fix);
  }
  const map = mapAt(document, fix.path);
  if (map === null || !FIX_KINDS.has(fix.kind)) {
    return refused('notFound');
  }
  const value = fix.kind === 'removeField' || fix.value === null ? undefined : parse(fix.value);
  return applyEdits(text, fieldEdits(text, map, fix.field, value));
}

/** Every fix, one after the other on the text each leaves — one result, so one edit of the model. */
function applyFixes(text: string, fixes: readonly WorkflowIssueFix[]): OperationResult {
  return inTurn(text, fixes, applyFix, false);
}

const OPERATIONS: { readonly [K in DocumentOperation['kind']]: Operation<K> } = {
  addStep,
  removeStep: (text, document, op) => removeStep(text, document, op.name),
  rename: (text, document, op) => rename(text, document, op.from, op.to),
  setField,
  link,
  unlink,
  setCondition,
  position,
  positions: (text, _document, op) => positions(text, op),
  clearLayout: (text, document) => clearLayout(text, document),
  moveInto,
  fix: (text, document, op) => applyFix(text, document, op.fix),
  fixAll: (text, _document, op) => applyFixes(text, op.fixes),
  insertBetween,
  duplicate,
  removeSteps: (text, _document, op) => removeSteps(text, op),
  wrap,
  paste,
  addNote: noteGesture,
  editNote: noteGesture,
  moveNote: noteGesture,
  removeNote: noteGesture,
  setLayout: (text, document, op) => layoutField(text, document, op.key, op.value),
  setTopField: (text, document, op) =>
    applyEdits(text, fieldEdits(text, document.contents as YAMLMap, op.field, op.value)),
};

/**
 * Applies one gesture of the canvas to the text (plan 36, B-11). A text that does not read is refused
 * — the canvas is off while it does not (S-63) —, and an operation that changes nothing is
 * `unchanged`, never an empty edit on the history (S-57).
 */
export function applyOperation(text: string, op: DocumentOperation): OperationResult {
  const document = read(text);
  if (document === null) {
    return refused('unreadable');
  }
  const apply = OPERATIONS[op.kind] as Operation<DocumentOperation['kind']>;
  return apply(text, document, op);
}

/** A name for a new step of [action] no step has yet: `notify`, then `notify-2`, `notify-3`… (S-76). */
export function freshName(text: string, action: string): string {
  const base = action.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'step';
  const document = read(text);
  const taken = new Set(
    document === null ? [] : everyStep(document).map((step) => String(step.pair.key.value)),
  );
  return freeName(base, taken);
}

/** Whether a text reads as YAML at all — what keeps the canvas on (S-63). */
export function readable(text: string): boolean {
  return read(text) !== null;
}
