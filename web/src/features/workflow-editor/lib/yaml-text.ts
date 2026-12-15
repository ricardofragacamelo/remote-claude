import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml';
import type { Document, Node, Pair, Scalar, YAMLMap } from 'yaml';

/**
 * Where things are in the text of a workflow, and how a stretch of it is replaced (plan 36, B-11;
 * plan 40, B-07…B-13): the helpers every operation of the document is written with. The `yaml`
 * library finds where a step, a field or a list is; the text is changed only by {@link Edit}s on the
 * lines an operation is about — comments, quotes and order outside them come back byte for byte (R-02).
 */

/** A name a step may take: the format's own pattern (`#/$defs/name`). */
export const STEP_NAME = /^[a-z][a-z0-9-]*$/;

/** The names the drawing keeps for itself (D-08). */
export const RESERVED = new Set(['$trigger', '$end', '$fail']);

/** Why an operation was refused — the text untouched (S-52, S-79). */
export type Refusal =
  | 'unreadable'
  | 'notFound'
  | 'nameTaken'
  | 'nameEmpty'
  | 'nameReserved'
  | 'nameInvalid'
  | 'afterOtherwise'
  | 'needsMaxVisits'
  /** Wrapping in a group asks for a run of steps of one list (plan 40, D-08). */
  | 'notContiguous'
  /** What was pasted is not steps of a workflow (plan 40, D-09). */
  | 'notSteps'
  /** The canvas has its ceiling of notes (plan 40, D-01). */
  | 'tooManyNotes';

/** What an operation came to: the new text, nothing to change (S-57), or why not. */
export type OperationResult =
  | { readonly kind: 'edited'; readonly text: string }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'refused'; readonly reason: Refusal };

/** One replacement of a stretch of the text. */
export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** A step found in the text: its pair, the map of steps it is in, and the group around it. */
export interface Found {
  readonly pair: Pair<Scalar, Node | null>;
  readonly list: YAMLMap;
  readonly group: string | null;
}

export const refused = (reason: Refusal): OperationResult => ({
  kind: 'refused',
  reason,
});

export function applyEdits(text: string, edits: readonly Edit[]): OperationResult {
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  let result = text;
  for (const edit of sorted) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result === text ? { kind: 'unchanged' } : { kind: 'edited', text: result };
}

export function lineStart(text: string, offset: number): number {
  return text.lastIndexOf('\n', offset - 1) + 1;
}

/** The offset just past the end of the line [offset] is on — its newline included. */
export function nextLine(text: string, offset: number): number {
  const end = text.indexOf('\n', offset);
  return end === -1 ? text.length : end + 1;
}

export function columnOf(text: string, offset: number): number {
  return offset - lineStart(text, offset);
}

/** Where a node starts — every node a parse gives has its range. */
export function startOf(node: unknown): number {
  return ((node as Node).range as [number, number, number])[0];
}

/** Where the content of a node ends — its last character, before what trails it. */
export function endOf(node: unknown): number {
  return ((node as Node).range as [number, number, number])[1];
}

/** Where the content of a value ends in the text — before the spaces and the newline that follow it. */
export function contentEnd(text: string, node: unknown): number {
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
export function read(text: string): Document | null {
  const document = parseDocument(text, { keepSourceTokens: false });
  return document.errors.length > 0 || !isMap(document.contents) ? null : document;
}

export function stepsOf(map: unknown): YAMLMap | null {
  if (!isMap(map)) {
    return null;
  }
  const steps = map.get('steps', true);
  return isMap(steps) ? steps : null;
}

/** Every step of the text, however deep, with where it is. */
export function everyStep(document: Document): Found[] {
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

export function findStep(document: Document, name: string): Found | null {
  return everyStep(document).find((step) => step.pair.key.value === name) ?? null;
}

/** The stretch a pair of a block map takes: its whole lines, from its key to the end of its value. */
export function blockOf(text: string, pair: Pair): { start: number; end: number } {
  const valueEnd = pair.value === null ? endOf(pair.key) : endOf(pair.value);
  return {
    start: lineStart(text, startOf(pair.key)),
    end: nextLine(text, Math.max(valueEnd - 1, 0)),
  };
}

export function pairOf(map: YAMLMap, key: string): Pair | null {
  return (map.items.find((item) => isScalar(item.key) && item.key.value === key) as Pair) ?? null;
}

/** A line to add a key to a block map at the end of it, with the indentation of its keys. */
export function keyLine(text: string, map: YAMLMap, key: string, value: string): Edit {
  const last = map.items.at(-1) as Pair;
  const at = nextLine(text, Math.max(endOf(last.value ?? last.key) - 1, 0));
  const indent = ' '.repeat(columnOf(text, startOf(last.key)));
  const lead = at === text.length && !text.endsWith('\n') ? '\n' : '';
  return { start: at, end: at, text: `${lead}${indent}${key}: ${value}\n` };
}

/** A key added to a flow map — `{ a: 1 }` becomes `{ a: 1, b: 2 }`. */
export function flowKey(text: string, map: YAMLMap, key: string, value: string): Edit {
  const last = map.items.at(-1) as Pair | undefined;
  if (last === undefined) {
    const close = text.lastIndexOf('}', endOf(map));
    return { start: close, end: close, text: ` ${key}: ${value} ` };
  }
  const at = endOf(last.value ?? last.key);
  return { start: at, end: at, text: `, ${key}: ${value}` };
}

/** Sets or takes out [field] of the map of a step, changing only its own line. */
export function fieldEdits(
  text: string,
  map: YAMLMap,
  field: string,
  value: unknown,
  /** The value already written as YAML — what the notes of the canvas write by hand (plan 40). */
  as?: string,
): Edit[] {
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
  const written = as ?? inline(value);
  if (pair !== null && pair.value !== null) {
    const current = text.slice(startOf(pair.value), contentEnd(text, pair.value));
    return current === written
      ? []
      : [
          {
            start: startOf(pair.value),
            end: contentEnd(text, pair.value),
            text: written,
          },
        ];
  }
  if (map.flow === true || map.items.length === 0) {
    return [flowKey(text, map, field, written)];
  }
  return [keyLine(text, map, field, written)];
}

/** A pair taken out of a flow map, with the comma that went with it. */
export function flowRemoval(map: YAMLMap, pair: Pair): Edit {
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

export function checkName(document: Document, name: string): Refusal | null {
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
export function stepBlock(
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
export function listOf(document: Document, group: string | null): YAMLMap | null {
  if (group === null) {
    return stepsOf(document.contents);
  }
  const found = findStep(document, group);
  return found === null ? null : stepsOf(found.pair.value);
}

/** Where a new step goes in [list]: after [after], or before the first — `null` when [after] is not there. */
export function insertionPoint(text: string, list: YAMLMap, after: string | null): number | null {
  if (after === null) {
    return lineStart(text, startOf((list.items[0] as Pair).key));
  }
  const pair = pairOf(list, after);
  return pair === null ? null : blockOf(text, pair).end;
}

/** The newline a text that does not end in one needs before what is added at its end. */
export function leadAt(text: string, at: number): string {
  return at === text.length && text !== '' && !text.endsWith('\n') ? '\n' : '';
}

/** The scalars of a step that name where it goes: its `next`, its branches, its `onError` and `onExhausted`. */
export function targetNodes(step: Node | null): Scalar[] {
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

export function layoutMap(document: Document): YAMLMap | null {
  const layout = (document.contents as YAMLMap).get('layout', true);
  return isMap(layout) ? layout : null;
}

/** The entry of [name] in the `layout` block, when there is one. */
export function layoutEntry(document: Document, name: string): Pair | null {
  const layout = layoutMap(document);
  return layout === null ? null : pairOf(layout, name);
}

export function stepMap(found: Found): YAMLMap | null {
  return isMap(found.pair.value) ? found.pair.value : null;
}

/** The map of step [name], when it is one in the text. */
export function stepMapNamed(document: Document, name: string): YAMLMap | null {
  const found = findStep(document, name);
  return found === null ? null : stepMap(found);
}

/** The place of [name] in the `layout` block, taken out with its step — nothing when it has none. */
export function layoutEntryRemoval(text: string, document: Document, name: string): Edit[] {
  const layout = layoutMap(document);
  const entry = layoutEntry(document, name);
  if (layout === null || entry === null) {
    return [];
  }
  return layout.flow === true
    ? [flowRemoval(layout, entry)]
    : [{ ...blockOf(text, entry), text: '' }];
}

/** A name for [base] that none of [taken] is: itself, then `-2`, `-3`… (S-76, plan 40 D-09). */
export function freeName(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) {
    return base;
  }
  let count = 2;
  while (taken.has(`${base}-${String(count)}`)) {
    count += 1;
  }
  return `${base}-${String(count)}`;
}

/** [then], when [name] is one a new step can take — the refusal of the name otherwise. */
export function named(
  document: Document,
  name: string,
  then: () => OperationResult,
): OperationResult {
  const problem = checkName(document, name);
  return problem === null ? then() : refused(problem);
}

/**
 * [items] applied one after the other, each on the text the one before left — one result, so one
 * edit of the model and one undo (plan 39, S-74; plan 40, S-43). With [stop], the first refusal is the
 * answer; without it, a refused item is passed by.
 */
export function inTurn<T>(
  text: string,
  items: readonly T[],
  apply: (current: string, document: Document, item: T) => OperationResult,
  stop: boolean,
): OperationResult {
  let current = text;
  for (const item of items) {
    const document = read(current);
    const result = document === null ? refused('unreadable') : apply(current, document, item);
    if (result.kind === 'refused' && stop) {
      return result;
    }
    if (result.kind === 'edited') {
      current = result.text;
    }
  }
  return current === text ? { kind: 'unchanged' } : { kind: 'edited', text: current };
}
