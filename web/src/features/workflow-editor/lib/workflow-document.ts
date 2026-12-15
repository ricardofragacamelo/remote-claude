import { isMap, isScalar, isSeq, parse, parseDocument, stringify, visit } from 'yaml';
import type { WorkflowIssueFix } from '@remote-claude/contracts';
import type { Document, Node, Pair, Scalar, YAMLMap, YAMLSeq } from 'yaml';

/**
 * The gestures of the canvas as edits of the text (plan 36, B-11; D-01): every one is a pure function
 * `(text, operation) → text` that changes **only** the lines it is about — comments, quotes, block
 * strings and order outside them come back byte for byte (R-02). The `yaml` library is used to find
 * where things are, never to write the document back.
 */

/** A name a step may take: the format's own pattern (`#/$defs/name`). */
export const STEP_NAME = /^[a-z][a-z0-9-]*$/;

/** The names the drawing keeps for itself (D-08). */
const RESERVED = new Set(['$trigger', '$end', '$fail']);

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
  | { readonly kind: 'clearLayout' }
  /** The certain correction of a problem, as the backend sent it (plan 39, D-18). */
  | { readonly kind: 'fix'; readonly fix: WorkflowIssueFix }
  /** Every correction at once — one edit, one undo (plan 39, S-74). */
  | { readonly kind: 'fixAll'; readonly fixes: readonly WorkflowIssueFix[] }
  | {
      readonly kind: 'moveInto';
      readonly name: string;
      readonly group: string | null;
    };

/** Why an operation was refused — the text untouched (S-52, S-79). */
export type Refusal =
  | 'unreadable'
  | 'notFound'
  | 'nameTaken'
  | 'nameEmpty'
  | 'nameReserved'
  | 'nameInvalid'
  | 'afterOtherwise'
  | 'needsMaxVisits';

/** What an operation came to: the new text, nothing to change (S-57), or why not. */
export type OperationResult =
  | { readonly kind: 'edited'; readonly text: string }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'refused'; readonly reason: Refusal };

/** One replacement of a stretch of the text. */
interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** A step found in the text: its pair, the map of steps it is in, and the group around it. */
interface Found {
  readonly pair: Pair<Scalar, Node | null>;
  readonly list: YAMLMap;
  readonly group: string | null;
}

const refused = (reason: Refusal): OperationResult => ({
  kind: 'refused',
  reason,
});

function applyEdits(text: string, edits: readonly Edit[]): OperationResult {
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  let result = text;
  for (const edit of sorted) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result === text ? { kind: 'unchanged' } : { kind: 'edited', text: result };
}

function lineStart(text: string, offset: number): number {
  return text.lastIndexOf('\n', offset - 1) + 1;
}

/** The offset just past the end of the line [offset] is on — its newline included. */
function nextLine(text: string, offset: number): number {
  const end = text.indexOf('\n', offset);
  return end === -1 ? text.length : end + 1;
}

function columnOf(text: string, offset: number): number {
  return offset - lineStart(text, offset);
}

/** Where a node starts — every node a parse gives has its range. */
function startOf(node: unknown): number {
  return ((node as Node).range as [number, number, number])[0];
}

/** Where the content of a node ends — its last character, before what trails it. */
function endOf(node: unknown): number {
  return ((node as Node).range as [number, number, number])[1];
}

/** Where the content of a value ends in the text — before the spaces and the newline that follow it. */
function contentEnd(text: string, node: unknown): number {
  let end = endOf(node);
  while (end > startOf(node) && /\s/.test(text.charAt(end - 1))) {
    end -= 1;
  }
  return end;
}

/** A value as YAML, on one line — quoted where the plain form would read as something else. */
export function inline(value: unknown): string {
  const flow = stringify(value, {
    collectionStyle: 'flow',
    lineWidth: 0,
  }).trimEnd();
  return flow;
}

/** The text as a YAML document whose top is a map — anything else is not a workflow to edit. */
function read(text: string): Document | null {
  const document = parseDocument(text, { keepSourceTokens: false });
  return document.errors.length > 0 || !isMap(document.contents) ? null : document;
}

function stepsOf(map: unknown): YAMLMap | null {
  if (!isMap(map)) {
    return null;
  }
  const steps = map.get('steps', true);
  return isMap(steps) ? steps : null;
}

/** Every step of the text, however deep, with where it is. */
function everyStep(document: Document): Found[] {
  const found: Found[] = [];
  const walk = (list: YAMLMap, group: string | null): void => {
    for (const pair of list.items as Pair<Scalar, Node | null>[]) {
      found.push({ pair, list, group });
      const inner = stepsOf(pair.value);
      if (inner !== null) {
        walk(inner, String(pair.key.value));
      }
    }
  };
  const top = stepsOf(document.contents);
  if (top !== null) {
    walk(top, null);
  }
  return found;
}

function findStep(document: Document, name: string): Found | null {
  return everyStep(document).find((step) => step.pair.key.value === name) ?? null;
}

/** The stretch a pair of a block map takes: its whole lines, from its key to the end of its value. */
function blockOf(text: string, pair: Pair): { start: number; end: number } {
  const valueEnd = pair.value === null ? endOf(pair.key) : endOf(pair.value);
  return {
    start: lineStart(text, startOf(pair.key)),
    end: nextLine(text, Math.max(valueEnd - 1, 0)),
  };
}

function pairOf(map: YAMLMap, key: string): Pair | null {
  return (map.items.find((item) => isScalar(item.key) && item.key.value === key) as Pair) ?? null;
}

/** A line to add a key to a block map at the end of it, with the indentation of its keys. */
function keyLine(text: string, map: YAMLMap, key: string, value: string): Edit {
  const last = map.items.at(-1) as Pair;
  const at = nextLine(text, Math.max(endOf(last.value ?? last.key) - 1, 0));
  const indent = ' '.repeat(columnOf(text, startOf(last.key)));
  const lead = at === text.length && !text.endsWith('\n') ? '\n' : '';
  return { start: at, end: at, text: `${lead}${indent}${key}: ${value}\n` };
}

/** A key added to a flow map — `{ a: 1 }` becomes `{ a: 1, b: 2 }`. */
function flowKey(text: string, map: YAMLMap, key: string, value: string): Edit {
  const last = map.items.at(-1) as Pair | undefined;
  if (last === undefined) {
    const close = text.lastIndexOf('}', endOf(map));
    return { start: close, end: close, text: ` ${key}: ${value} ` };
  }
  const at = endOf(last.value ?? last.key);
  return { start: at, end: at, text: `, ${key}: ${value}` };
}

/** Sets or takes out [field] of the map of a step, changing only its own line. */
function fieldEdits(text: string, map: YAMLMap, field: string, value: unknown): Edit[] {
  const pair = pairOf(map, field);
  if (value === undefined) {
    if (pair === null) {
      return [];
    }
    if (map.flow === true) {
      return [flowRemoval(map, pair)];
    }
    return [{ ...blockOf(text, pair), text: '' }];
  }
  const written = inline(value);
  if (pair !== null && pair.value !== null) {
    const current = text.slice(startOf(pair.value), contentEnd(text, pair.value));
    return current === written
      ? []
      : [{ start: startOf(pair.value), end: contentEnd(text, pair.value), text: written }];
  }
  if (map.flow === true || map.items.length === 0) {
    return [flowKey(text, map, field, written)];
  }
  return [keyLine(text, map, field, written)];
}

/** A pair taken out of a flow map, with the comma that went with it. */
function flowRemoval(map: YAMLMap, pair: Pair): Edit {
  const index = map.items.indexOf(pair);
  const start = startOf(pair.key);
  const end = endOf(pair.value ?? pair.key);
  if (index < map.items.length - 1) {
    const next = startOf((map.items[index + 1] as Pair).key);
    return { start, end: next, text: '' };
  }
  const previous = index === 0 ? null : (map.items[index - 1] as Pair);
  const from = previous === null ? start : endOf(previous.value ?? previous.key);
  return { start: from, end, text: '' };
}

function checkName(document: Document, name: string): Refusal | null {
  if (name.trim() === '') {
    return 'nameEmpty';
  }
  if (RESERVED.has(name)) {
    return 'nameReserved';
  }
  if (!STEP_NAME.test(name)) {
    return 'nameInvalid';
  }
  return findStep(document, name) === null ? null : 'nameTaken';
}

/** The lines of a new step, at [indent]. */
function stepBlock(
  indent: string,
  name: string,
  action: string,
  fields: Readonly<Record<string, unknown>>,
): string {
  const lines = [`${indent}${name}:`, `${indent}  action: ${inline(action)}`];
  for (const [key, value] of Object.entries(fields)) {
    lines.push(`${indent}  ${key}: ${inline(value)}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Where the steps of a group — or of the top — are, creating nothing. */
function listOf(document: Document, group: string | null): YAMLMap | null {
  if (group === null) {
    return stepsOf(document.contents);
  }
  const found = findStep(document, group);
  return found === null ? null : stepsOf(found.pair.value);
}

function addStep(
  text: string,
  document: Document,
  op: Extract<DocumentOperation, { kind: 'addStep' }>,
): OperationResult {
  const problem = checkName(document, op.name);
  if (problem !== null) {
    return refused(problem);
  }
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

/** Where a new step goes in [list]: after [after], or before the first — `null` when [after] is not there. */
function insertionPoint(text: string, list: YAMLMap, after: string | null): number | null {
  if (after === null) {
    return lineStart(text, startOf((list.items[0] as Pair).key));
  }
  const pair = pairOf(list, after);
  return pair === null ? null : blockOf(text, pair).end;
}

/** The newline a text that does not end in one needs before what is added at its end. */
function leadAt(text: string, at: number): string {
  return at === text.length && text !== '' && !text.endsWith('\n') ? '\n' : '';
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
  return { start: startOf(steps.value), end: endOf(steps.value), text: written };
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

/** The scalars of a step that name where it goes: its `next`, its branches, its `onError` and `onExhausted`. */
function targetNodes(step: Node | null): Scalar[] {
  if (!isMap(step)) {
    return [];
  }
  const next = step.get('next', true);
  const nodes: unknown[] = isSeq(next)
    ? next.items.map((item) => (isMap(item) ? item.get('goto', true) : null))
    : [next];
  for (const key of ['onError', 'onExhausted']) {
    const fallback = step.get(key, true);
    nodes.push(isMap(fallback) ? fallback.get('goto', true) : null);
  }
  return nodes.filter((node): node is Scalar => isScalar(node));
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

function layoutMap(document: Document): YAMLMap | null {
  const layout = (document.contents as YAMLMap).get('layout', true);
  return isMap(layout) ? layout : null;
}

/** The entry of [name] in the `layout` block, when there is one. */
function layoutEntry(document: Document, name: string): Pair | null {
  const layout = layoutMap(document);
  return layout === null ? null : pairOf(layout, name);
}

function layoutEntryRemoval(text: string, document: Document, name: string): Edit[] {
  const layout = layoutMap(document);
  const entry = layoutEntry(document, name);
  if (layout === null || entry === null) {
    return [];
  }
  return layout.flow === true
    ? [flowRemoval(layout, entry)]
    : [{ ...blockOf(text, entry), text: '' }];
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

function stepMap(found: Found): YAMLMap | null {
  return isMap(found.pair.value) ? found.pair.value : null;
}

/** The map of step [name], when it is one in the text. */
function stepMapNamed(document: Document, name: string): YAMLMap | null {
  const found = findStep(document, name);
  return found === null ? null : stepMap(found);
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
    { start: startOf(next), end: contentEnd(text, next), text: inline(collapsed(remaining)) },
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
  const at = { x: Math.round(op.x), y: Math.round(op.y) };
  const layout = layoutMap(document);
  if (layout !== null) {
    return applyEdits(text, fieldEdits(text, layout, op.node, at));
  }
  const block = `layout:\n  ${op.node}: ${inline(at)}\n`;
  const existing = pairOf(document.contents as YAMLMap, 'layout');
  if (existing !== null) {
    // A `layout` that is no map — empty, or written by hand as something else — is written over.
    return applyEdits(text, [{ ...blockOf(text, existing), text: block }]);
  }
  const lead = text.endsWith('\n') ? '' : '\n';
  return applyEdits(text, [{ start: text.length, end: text.length, text: `${lead}${block}` }]);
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

/** Each operation, by its kind. */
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

/** [fix] applied to [text]: the field added with the value, taken out, or the format set. */
function applyFix(text: string, document: Document, fix: WorkflowIssueFix): OperationResult {
  const map = mapAt(document, fix.path);
  if (map === null || !FIX_KINDS.has(fix.kind)) {
    return refused('notFound');
  }
  const value = fix.kind === 'removeField' || fix.value === null ? undefined : parse(fix.value);
  return applyEdits(text, fieldEdits(text, map, fix.field, value));
}

/** Every fix, one after the other on the text each leaves — one result, so one edit of the model. */
function applyFixes(text: string, fixes: readonly WorkflowIssueFix[]): OperationResult {
  let current = text;
  for (const fix of fixes) {
    const document = read(current);
    const result = document === null ? refused('unreadable') : applyFix(current, document, fix);
    if (result.kind === 'edited') {
      current = result.text;
    }
  }
  return current === text ? { kind: 'unchanged' } : { kind: 'edited', text: current };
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
  clearLayout: (text, document) => clearLayout(text, document),
  moveInto,
  fix: (text, document, op) => applyFix(text, document, op.fix),
  fixAll: (text, _document, op) => applyFixes(text, op.fixes),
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
  if (!taken.has(base)) {
    return base;
  }
  let count = 2;
  while (taken.has(`${base}-${String(count)}`)) {
    count += 1;
  }
  return `${base}-${String(count)}`;
}

/** Whether a text reads as YAML at all — what keeps the canvas on (S-63). */
export function readable(text: string): boolean {
  return read(text) !== null;
}
