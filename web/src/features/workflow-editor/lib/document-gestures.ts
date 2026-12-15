import { isMap, isScalar, isSeq, parse } from 'yaml';
import type { Document, Node, Pair, Scalar, YAMLMap } from 'yaml';

import {
  applyEdits,
  blockOf,
  checkName,
  columnOf,
  everyStep,
  fieldEdits,
  findStep,
  freeName,
  inTurn,
  layoutEntryRemoval,
  named,
  flowRemoval,
  inline,
  insertionPoint,
  lineStart,
  pairOf,
  read,
  refused,
  startOf,
  endOf,
  stepBlock,
  targetNodes,
} from './yaml-text';
import type { Edit, Found, OperationResult } from './yaml-text';

/**
 * The gestures of the canvas that plan 40 adds (B-07…B-13) as edits of the text: inserting a step
 * on a link, duplicating, removing several, wrapping a run of steps in a group, pasting steps and the
 * notes of the canvas. Each is one operation — one edit of the model, one undo — that changes only
 * the lines it is about (R-01).
 */

/** The ceiling of the notes of a canvas — the format's (plan 40, D-01). */
export const NOTES_CEILING = 50;

/** The first line of steps copied from the canvas (plan 40, D-09). */
export const STEPS_FRAGMENT = '# remote-claude/workflow-steps@1';

/** Which way out of a step a link of the drawing is — the kinds of the graph's edges. */
export type LinkKind = 'next' | 'branch' | 'else' | 'loopBack' | 'error' | 'exhausted';

/** The operations of this module, as the document's union takes them. */
export type GestureOperation =
  | {
      /** A step put on the link from [from] to [to], in the same branch (plan 40, D-07). */
      readonly kind: 'insertBetween';
      readonly name: string;
      readonly action: string;
      readonly fields?: Readonly<Record<string, unknown>>;
      readonly from: string;
      readonly to: string;
      readonly link: LinkKind;
      /** The place of the branch in the `next` list — `null` for a link that is not one. */
      readonly branch: number | null;
    }
  | { readonly kind: 'duplicate'; readonly name: string; readonly as: string }
  | { readonly kind: 'removeSteps'; readonly names: readonly string[] }
  | {
      readonly kind: 'wrap';
      readonly names: readonly string[];
      readonly group: string;
      readonly action: 'foreach' | 'repeat';
    }
  | {
      /** Steps copied — a `steps` map —, put after [after], renamed where they collide (D-09). */
      readonly kind: 'paste';
      readonly fragment: string;
      readonly after: string | null;
    }
  | { readonly kind: 'addNote'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'editNote'; readonly id: string; readonly text: string }
  | { readonly kind: 'moveNote'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'removeNote'; readonly id: string }
  | { readonly kind: 'setLayout'; readonly key: '$direction'; readonly value: string | undefined };

/** The step right after [found] in its list, by name — `null` when it is the last. */
function successorOf(found: Found): string | null {
  const index = found.list.items.indexOf(found.pair);
  const next = found.list.items[index + 1] as Pair<Scalar> | undefined;
  return next === undefined ? null : String(next.key.value);
}

/** The scalar of [step] that is the way out a link of [kind] and [branch] goes by — `null` when implicit. */
function exitOf(step: Node | null, kind: LinkKind, branch: number | null): Scalar | null {
  if (!isMap(step)) {
    return null;
  }
  if (kind === 'error' || kind === 'exhausted') {
    return gotoOf(step.get(kind === 'error' ? 'onError' : 'onExhausted', true));
  }
  const next = step.get('next', true);
  if (isSeq(next) && branch !== null) {
    return gotoOf(next.items[branch]);
  }
  return isScalar(next) ? next : null;
}

/** The `goto` of a branch or a fallback, when it is a name written. */
function gotoOf(holder: unknown): Scalar | null {
  const goto = isMap(holder) ? holder.get('goto', true) : null;
  return isScalar(goto) ? goto : null;
}

/** [fields] with the `next` the new step needs to go on to [to] — none when [to] is just below it. */
function withNext(
  fields: Readonly<Record<string, unknown>>,
  to: string,
  below: string | null,
): Readonly<Record<string, unknown>> {
  return to === below || to.startsWith('$') ? fields : { ...fields, next: to };
}

/** The edit that puts the block of a new step after [found], at the indentation of its list. */
function blockAfter(text: string, found: Found, block: (indent: string) => string): Edit {
  const at = insertionPoint(text, found.list, String(found.pair.key.value)) as number;
  const indent = ' '.repeat(columnOf(text, startOf(found.pair.key)));
  return { start: at, end: at, text: block(indent) };
}

/** A step put first — on the link that leaves the trigger. */
function insertFirst(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: 'insertBetween' }>,
  fields: Readonly<Record<string, unknown>>,
): OperationResult {
  const first = everyStep(document).find((step) => step.group === null);
  if (first === undefined || first.list.flow === true) {
    return refused('notFound');
  }
  const at = lineStart(text, startOf(first.pair.key));
  const indent = ' '.repeat(columnOf(text, startOf(first.pair.key)));
  return applyEdits(text, [
    { start: at, end: at, text: stepBlock(indent, op.name, op.action, fields) },
  ]);
}

export function insertBetween(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: 'insertBetween' }>,
): OperationResult {
  return named(document, op.name, () => insertNamed(text, document, op));
}

/** A step put on a link once its name is one it can take. */
function insertNamed(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: 'insertBetween' }>,
): OperationResult {
  const fields = op.fields ?? {};
  if (op.from === '$trigger') {
    return insertFirst(text, document, op, fields);
  }
  const found = findStep(document, op.from);
  if (found === null || found.list.flow === true) {
    return refused('notFound');
  }
  return insertAfter(text, found, op, fields);
}

/** A step put after [found], on its link to [op.to]: the link's scalar points at it, it goes on to [op.to]. */
function insertAfter(
  text: string,
  found: Found,
  op: Extract<GestureOperation, { kind: 'insertBetween' }>,
  fields: Readonly<Record<string, unknown>>,
): OperationResult {
  const below = successorOf(found);
  const exit = exitOf(found.pair.value, op.link, op.branch);
  if (exit === null && !(op.link === 'next' && op.to === (below ?? '$end'))) {
    // Only the implicit `next` — the step below, or the end — has no scalar to point again.
    return refused('notFound');
  }
  const edits: Edit[] = [
    blockAfter(text, found, (indent) =>
      stepBlock(indent, op.name, op.action, withNext(fields, op.to, below)),
    ),
  ];
  if (exit !== null) {
    edits.push({ start: startOf(exit), end: endOf(exit), text: op.name });
  }
  return applyEdits(text, edits);
}

export function duplicate(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: 'duplicate' }>,
): OperationResult {
  const problem = checkName(document, op.as);
  if (problem !== null) {
    return refused(problem);
  }
  const found = findStep(document, op.name);
  if (found === null || found.list.flow === true) {
    return refused('notFound');
  }
  const { start, end } = blockOf(text, found.pair);
  const keyStart = startOf(found.pair.key) - start;
  const keyEnd = endOf(found.pair.key) - start;
  const source = text.slice(start, end);
  const copy = source.slice(0, keyStart) + op.as + source.slice(keyEnd);
  const written = copy.endsWith('\n') ? copy : `${copy}\n`;
  return applyEdits(text, [{ start: end, end, text: written }]);
}

/**
 * The way out of [found] when it is a simple one — its `next` written, or the step below it —, what
 * a step that pointed at it points at once it is gone; `null` for branches or a fall to the end.
 */
function simpleExit(found: Found): string | null {
  if (!isMap(found.pair.value)) {
    return null;
  }
  const next = found.pair.value.get('next', true);
  if (next === undefined || next === null) {
    return successorOf(found);
  }
  return isScalar(next) && typeof next.value === 'string' ? next.value : null;
}

/** What step [other] writes to go on where [name] went, once it is gone — the edits of its `next`. */
function rewired(
  text: string,
  other: Found,
  name: string,
  onward: string | null,
  below: string | null,
): Edit[] {
  const map = other.pair.value as YAMLMap;
  const next = map.get('next', true);
  if (isScalar(next) && next.value === name) {
    // The step below it, once the gone one is out, is where it falls without a `next`.
    return onward === null || onward === below
      ? fieldEdits(text, map, 'next', undefined)
      : [{ start: startOf(next), end: endOf(next), text: onward }];
  }
  // It fell into the gone one, with no `next`: it goes on where that one went, written now.
  const fell = (next === undefined || next === null) && successorOf(other) === name;
  return fell && onward !== null && onward !== below ? fieldEdits(text, map, 'next', onward) : [];
}

/** One step taken out, the steps that went to it by a simple way going on where it went (B-08). */
function removeOne(text: string, name: string): OperationResult {
  const document = read(text);
  const found = document === null ? null : findStep(document, name);
  if (document === null || found === null) {
    return refused('notFound');
  }
  const onward = simpleExit(found);
  const below = successorOf(found);
  const edits: Edit[] = [
    found.list.flow === true
      ? flowRemoval(found.list, found.pair)
      : { ...blockOf(text, found.pair), text: '' },
    ...layoutEntryRemoval(text, document, name),
  ];
  for (const other of everyStep(document)) {
    if (other !== found && isMap(other.pair.value)) {
      // The step below the one that falls into the gone step is the one below the gone step.
      const after = successorOf(other) === name ? below : successorOf(other);
      edits.push(...rewired(text, other, name, onward, after));
    }
  }
  return applyEdits(text, edits);
}

export function removeSteps(
  text: string,
  op: Extract<GestureOperation, { kind: 'removeSteps' }>,
): OperationResult {
  return inTurn(text, op.names, (current, _document, name) => removeOne(current, name), true);
}

/** [lines] moved [by] columns right — an empty line stays empty. */
function indented(lines: string, by: number): string {
  const pad = ' '.repeat(by);
  return lines
    .split('\n')
    .map((line) => (line === '' ? line : pad + line))
    .join('\n');
}

/** The steps [names] when they are a run of one list, in its order — `null` when they are not. */
function runOf(document: Document, names: readonly string[]): Found[] | null {
  const found = names.map((name) => findStep(document, name));
  if (found.length === 0 || found.some((step) => step === null)) {
    return null;
  }
  const steps = (found as Found[]).sort(
    (a, b) => a.list.items.indexOf(a.pair) - b.list.items.indexOf(b.pair),
  );
  const list = steps[0]?.list;
  const first = list === undefined ? -1 : list.items.indexOf((steps[0] as Found).pair);
  const contiguous = steps.every(
    (step, index) => step.list === list && list.items.indexOf(step.pair) === first + index,
  );
  return contiguous && list?.flow !== true ? steps : null;
}

/** The fields of a group of [action] around a run whose last step is [last]. */
function groupHead(action: 'foreach' | 'repeat', last: string): string {
  return action === 'foreach'
    ? 'items: [first, second]'
    : `until: { steps.${last}.status: { equals: completed } }`;
}

export function wrap(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: 'wrap' }>,
): OperationResult {
  const problem = checkName(document, op.group);
  if (problem !== null) {
    return refused(problem);
  }
  const run = runOf(document, op.names);
  if (run === null) {
    return refused('notContiguous');
  }
  const first = run[0] as Found;
  const last = run.at(-1) as Found;
  const start = blockOf(text, first.pair).start;
  const end = blockOf(text, last.pair).end;
  const indent = ' '.repeat(columnOf(text, startOf(first.pair.key)));
  const body = indented(text.slice(start, end).replace(/\n?$/, '\n'), 4).replace(/ +\n$/, '\n');
  const head = [
    `${indent}${op.group}:`,
    `${indent}  action: ${op.action}`,
    `${indent}  ${groupHead(op.action, String(last.pair.key.value))}`,
    `${indent}  steps:`,
  ].join('\n');
  const inside = new Set(op.names);
  const edits: Edit[] = [{ start, end, text: `${head}\n${body}` }];
  // What went to the first step of the run now goes to the group around it.
  for (const other of everyStep(document)) {
    if (!inside.has(String(other.pair.key.value))) {
      for (const node of targetNodes(other.pair.value)) {
        if (node.value === first.pair.key.value) {
          edits.push({ start: startOf(node), end: endOf(node), text: op.group });
        }
      }
    }
  }
  return applyEdits(text, edits);
}

/** Every step a `steps` map declares — the ones inside its groups too. */
function declared(steps: Record<string, unknown>): string[] {
  return Object.entries(steps).flatMap(([name, body]) => {
    const inner = isRecordLike(body) ? body['steps'] : undefined;
    return [name, ...(isRecordLike(inner) ? declared(inner) : [])];
  });
}

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether [value] is a `steps` map: each entry a map with a written `action`. */
function isStepsMap(value: unknown): value is Record<string, Record<string, unknown>> {
  return (
    isRecordLike(value) &&
    Object.keys(value).length > 0 &&
    Object.values(value).every((step) => isRecordLike(step) && typeof step['action'] === 'string')
  );
}

/** [fragment] with [from] named [to] everywhere a step is named: its key, a way out, a session, a template. */
function renamedIn(fragment: string, from: string, to: string): string {
  const escaped = from.replaceAll('-', '\\-');
  return fragment
    .replace(new RegExp(`^(\\s*)${escaped}:`, 'gm'), `$1${to}:`)
    .replace(new RegExp(`((?:next|goto|session): )${escaped}(?=\\s|,|}|$)`, 'gm'), `$1${to}`)
    .replace(new RegExp(`steps\\.${escaped}(?=[.\\s}'"]|$)`, 'g'), `steps.${to}`);
}

/** [fragment] without the `next` lines that go to a step it does not have (D-09). */
function cutOutside(fragment: string, names: ReadonlySet<string>): string {
  return fragment
    .split('\n')
    .filter((line) => {
      const next = /^\s*next: ([a-z][a-z0-9-]*)\s*$/.exec(line);
      return next === null || names.has(next[1] as string);
    })
    .join('\n');
}

/** What a paste puts in the text: the fragment read, renamed and cut — or why it cannot. */
export function readFragment(
  fragment: string,
  taken: ReadonlySet<string>,
): { readonly text: string; readonly names: readonly string[] } | null {
  let parsed: unknown;
  try {
    parsed = parse(fragment);
  } catch {
    return null;
  }
  if (!isStepsMap(parsed)) {
    return null;
  }
  const names = declared(parsed);
  const used = new Set(taken);
  let text = fragment.replace(/^# remote-claude\/workflow-steps@1\n/, '');
  const final: string[] = [];
  for (const name of names) {
    const fresh = freeName(name, used);
    used.add(fresh);
    final.push(fresh);
    if (fresh !== name) {
      text = renamedIn(text, name, `\u0000${fresh}`);
    }
  }
  text = text.replaceAll('\u0000', '');
  return { text: cutOutside(text, new Set(final)), names: final };
}

export function paste(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: 'paste' }>,
): OperationResult {
  const taken = new Set(everyStep(document).map((step) => String(step.pair.key.value)));
  const read = readFragment(op.fragment, taken);
  if (read === null) {
    return refused('notSteps');
  }
  const top = everyStep(document).filter((step) => step.group === null);
  const anchor =
    op.after === null ? null : (top.find((step) => step.pair.key.value === op.after) ?? null);
  const last = top.at(-1);
  if (last === undefined || last.list.flow === true) {
    return refused('notFound');
  }
  const indent = columnOf(text, startOf(last.pair.key));
  const block = indented(read.text.replace(/\n*$/, '\n'), indent);
  const at = blockOf(text, (anchor ?? last).pair).end;
  return applyEdits(text, [{ start: at, end: at, text: block }]);
}

/** One note of the canvas, as the text keeps it. */
interface Note {
  id: string;
  x: number;
  y: number;
  text: string;
}

/** The notes the text has, as written — none when there are none, or they are not a list. */
function notesOf(document: Document): Note[] {
  const layout = (document.contents as YAMLMap).get('layout', true);
  const notes = isMap(layout) ? layout.get('$notes', true) : undefined;
  return isSeq(notes) ? (notes.toJSON() as Note[]) : [];
}

/**
 * A key of ours in the `layout` block set to [value] — or taken out —, the block made at the end of
 * the text when there is none (plan 40, D-01), as `position` does for a step.
 */
export function layoutField(
  text: string,
  document: Document,
  key: string,
  value: unknown,
  as?: string,
): OperationResult {
  const root = document.contents as YAMLMap;
  const layout = root.get('layout', true);
  const existing = pairOf(root, 'layout');
  if (isMap(layout)) {
    // The last key of the block taken out takes the block with it: an empty `layout` is no map.
    const alone = value === undefined && layout.items.length === 1 && pairOf(layout, key) !== null;
    return alone && existing !== null
      ? applyEdits(text, [{ ...blockOf(text, existing), text: '' }])
      : applyEdits(text, fieldEdits(text, layout, key, value, as));
  }
  if (value === undefined) {
    return { kind: 'unchanged' };
  }
  const block = `layout:\n  ${key}: ${as ?? inline(value)}\n`;
  if (existing !== null) {
    return applyEdits(text, [{ ...blockOf(text, existing), text: block }]);
  }
  const lead = text.endsWith('\n') ? '' : '\n';
  return applyEdits(text, [{ start: text.length, end: text.length, text: `${lead}${block}` }]);
}

/** The notes after one of the four gestures on them — `null` when the note is not there. */
function notesAfter(
  notes: Note[],
  op: Extract<GestureOperation, { kind: `${string}Note` }>,
): Note[] | null {
  const index = notes.findIndex((note) => note.id === op.id);
  if (op.kind === 'addNote') {
    return [...notes, { id: op.id, x: Math.round(op.x), y: Math.round(op.y), text: '' }];
  }
  if (index === -1) {
    return null;
  }
  const note = notes[index] as Note;
  const changed =
    op.kind === 'editNote'
      ? { ...note, text: op.text }
      : op.kind === 'moveNote'
        ? { ...note, x: Math.round(op.x), y: Math.round(op.y) }
        : null;
  return changed === null
    ? notes.filter((_, at) => at !== index)
    : notes.map((each, at) => (at === index ? changed : each));
}

export function noteGesture(
  text: string,
  document: Document,
  op: Extract<GestureOperation, { kind: `${string}Note` }>,
): OperationResult {
  const notes = notesOf(document);
  if (op.kind === 'addNote' && notes.length >= NOTES_CEILING) {
    return refused('tooManyNotes');
  }
  const after = notesAfter(notes, op);
  if (after === null) {
    return refused('notFound');
  }
  return after.length === 0
    ? layoutField(text, document, '$notes', undefined)
    : layoutField(text, document, '$notes', after, notesWritten(after));
}

/**
 * The notes as one line of YAML: the text of each in double quotes, the way JSON writes a string —
 * a note of several lines stays on the line of its list (B-12).
 */
function notesWritten(notes: readonly Note[]): string {
  const each = notes.map(
    (note) =>
      `{ id: ${inline(note.id)}, x: ${String(note.x)}, y: ${String(note.y)}, text: ${JSON.stringify(note.text)} }`,
  );
  return `[${each.join(', ')}]`;
}

/** What the canvas copies: the steps [names], in the order of the text, as a fragment (D-09). */
export function copySteps(text: string, names: readonly string[]): string | null {
  const document = read(text);
  if (document === null) {
    return null;
  }
  const chosen = new Set(names);
  const blocks = everyStep(document)
    .filter((step) => chosen.has(String(step.pair.key.value)) && step.list.flow !== true)
    // A step inside a group copied with its group goes with it, not twice.
    .filter((step) => step.group === null || !chosen.has(step.group))
    .map((step) => {
      const { start, end } = blockOf(text, step.pair);
      const column = columnOf(text, startOf(step.pair.key));
      return text
        .slice(start, end)
        .split('\n')
        .map((line) => line.slice(Math.min(column, line.length - line.trimStart().length)))
        .join('\n')
        .replace(/\n?$/, '\n');
    });
  return blocks.length === 0 ? null : `${STEPS_FRAGMENT}\n${blocks.join('')}`;
}

/** Whether [names] are a run of steps of one list, one after the other — what a group wraps (D-08). */
export function isRun(text: string, names: readonly string[]): boolean {
  const document = read(text);
  return document !== null && runOf(document, names) !== null;
}
