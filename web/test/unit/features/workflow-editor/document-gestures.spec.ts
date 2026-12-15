import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import {
  copySteps,
  isRun,
  readFragment,
  STEPS_FRAGMENT,
} from '@/features/workflow-editor/lib/document-gestures';
import { applyOperation } from '@/features/workflow-editor/lib/workflow-document';
import type { DocumentOperation } from '@/features/workflow-editor/lib/workflow-document';

const HEAD = `# kept as written
format: remote-claude/workflow@1
name: 'Gestures'
trigger: { on: manual }
`;

/** A text of [steps] — the lines of the `steps` map, indented by two. */
function text(steps: string, tail = ''): string {
  return `${HEAD}steps:\n${steps}${tail}`;
}

const CHAIN = text(`  first:
    action: notify
    message: "one" # said once
  second:
    action: notify
    message: two
  third:
    action: notify
    message: three
`);

function edited(source: string, op: DocumentOperation): string {
  const result = applyOperation(source, op);
  if (result.kind !== 'edited') {
    throw new Error(`not edited: ${JSON.stringify(result)}`);
  }
  return result.text;
}

function stepsOf(source: string): Record<string, Record<string, unknown>> {
  return (parse(source) as { steps: Record<string, Record<string, unknown>> }).steps;
}

const INSERT = {
  kind: 'insertBetween',
  name: 'check',
  action: 'verify',
  fields: { command: 'npm test' },
} as const;

describe('a step put on a link — plan 40, B-07, D-07', () => {
  it('goes between two steps of an implicit next, with no `next` of its own — S-25, S-28', () => {
    const after = edited(CHAIN, {
      ...INSERT,
      from: 'first',
      to: 'second',
      link: 'next',
      branch: null,
    });

    expect(Object.keys(stepsOf(after))).toEqual(['first', 'check', 'second', 'third']);
    expect(stepsOf(after)['check']).toEqual({ action: 'verify', command: 'npm test' });
    expect(after).toContain('message: "one" # said once');
  });

  it('points a written `next` at it, and goes on where it went — S-25', () => {
    const source = text(`  first:
    action: notify
    message: one
    next: third
  second: { action: notify, message: two }
  third: { action: notify, message: three }
`);
    const after = edited(source, {
      ...INSERT,
      from: 'first',
      to: 'third',
      link: 'next',
      branch: null,
    });

    expect(stepsOf(after)['first']?.['next']).toBe('check');
    expect(stepsOf(after)['check']?.['next']).toBe('third');
    expect(stepsOf(after)['second']).toEqual({ action: 'notify', message: 'two' });
  });

  it('takes one branch of a decision, the others as they were — S-26', () => {
    const source = text(`  ask:
    action: notify
    message: m
    next:
      - when: { inputs.ok: { equals: true } }
        goto: yes
      - goto: no
  yes: { action: notify, message: y }
  no: { action: notify, message: n }
`);
    const after = edited(source, { ...INSERT, from: 'ask', to: 'no', link: 'else', branch: 1 });
    const next = stepsOf(after)['ask']?.['next'] as { goto: string; when?: unknown }[];

    expect(next.map((branch) => branch.goto)).toEqual(['yes', 'check']);
    expect(next[0]?.when).toEqual({ 'inputs.ok': { equals: true } });
    expect(stepsOf(after)['check']?.['next']).toBe('no');
  });

  it('takes the way of an error, the condition staying where it was — S-27', () => {
    const source = text(`  first:
    action: notify
    message: one
    onError: { goto: third }
  second: { action: notify, message: two }
  third: { action: notify, message: three }
`);
    const after = edited(source, {
      ...INSERT,
      from: 'first',
      to: 'third',
      link: 'error',
      branch: null,
    });

    expect(stepsOf(after)['first']?.['onError']).toEqual({ goto: 'check' });
    expect(stepsOf(after)['check']?.['next']).toBe('third');
  });

  it('goes first when the link leaves the trigger', () => {
    const after = edited(CHAIN, {
      ...INSERT,
      from: '$trigger',
      to: 'first',
      link: 'next',
      branch: null,
    });
    expect(Object.keys(stepsOf(after))[0]).toBe('check');
  });

  it('goes last on the link to the end, falling to it with no `next`', () => {
    const after = edited(CHAIN, {
      ...INSERT,
      from: 'third',
      to: '$end',
      link: 'next',
      branch: null,
    });
    expect(Object.keys(stepsOf(after))).toEqual(['first', 'second', 'third', 'check']);
    expect(stepsOf(after)['check']?.['next']).toBeUndefined();
  });

  it('refuses a name taken, and a link that is not there, leaving the text — S-29', () => {
    expect(
      applyOperation(CHAIN, {
        ...INSERT,
        name: 'second',
        from: 'first',
        to: 'second',
        link: 'next',
        branch: null,
      }),
    ).toEqual({ kind: 'refused', reason: 'nameTaken' });
    expect(
      applyOperation(CHAIN, { ...INSERT, from: 'first', to: 'third', link: 'next', branch: null }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
  });
});

describe('the menu of a node — plan 40, B-08', () => {
  it('duplicates a step right after it, with the same body — S-33', () => {
    const after = edited(CHAIN, { kind: 'duplicate', name: 'first', as: 'first-2' });

    expect(Object.keys(stepsOf(after))).toEqual(['first', 'first-2', 'second', 'third']);
    expect(stepsOf(after)['first-2']).toEqual(stepsOf(after)['first']);
    expect(after.match(/# said once/g)).toHaveLength(2);
  });

  it('takes a step out of a chain, the one before going on where it went — S-36', () => {
    const source = text(`  first: { action: notify, message: one, next: second }
  second: { action: notify, message: two, next: third }
  other: { action: notify, message: o }
  third: { action: notify, message: three }
`);
    const after = edited(source, { kind: 'removeSteps', names: ['second'] });

    expect(Object.keys(stepsOf(after))).toEqual(['first', 'other', 'third']);
    expect(stepsOf(after)['first']?.['next']).toBe('third');
  });

  it('writes the way on for a step that fell into the one taken out', () => {
    const source = text(`  first: { action: notify, message: one }
  second: { action: notify, message: two, next: fourth }
  third: { action: notify, message: three }
  fourth: { action: notify, message: four }
`);
    const after = edited(source, { kind: 'removeSteps', names: ['second'] });

    expect(stepsOf(after)['first']?.['next']).toBe('fourth');
  });

  it('leaves a branch that pointed at it, for the problems to say — S-37', () => {
    const source = text(`  ask:
    action: notify
    message: m
    next:
      - when: { inputs.ok: { equals: true } }
        goto: gone
      - goto: kept
  gone: { action: notify, message: g }
  kept: { action: notify, message: k }
`);
    const after = edited(source, { kind: 'removeSteps', names: ['gone'] });

    expect(after).toContain('goto: gone');
    expect(stepsOf(after)['gone']).toBeUndefined();
  });

  it('takes its place in the layout with it, in a list written inline too', () => {
    const source = `${HEAD}steps: { first: { action: notify, message: one }, second: { action: notify, message: two } }\nlayout:\n  first: { x: 1, y: 2 }\n  second: { x: 3, y: 4 }\n`;
    const after = edited(source, { kind: 'removeSteps', names: ['first'] });

    expect(Object.keys(stepsOf(after))).toEqual(['second']);
    expect((parse(after) as { layout: object }).layout).toEqual({ second: { x: 3, y: 4 } });
  });

  it('takes several out as one edit, and refuses one that is not there — S-46', () => {
    const after = edited(CHAIN, { kind: 'removeSteps', names: ['first', 'third'] });
    expect(Object.keys(stepsOf(after))).toEqual(['second']);
    expect(applyOperation(CHAIN, { kind: 'removeSteps', names: ['nobody'] })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
  });
});

describe('a run of steps wrapped in a group — plan 40, B-09, D-08', () => {
  it('wraps three steps in a repeat, and what went to the first goes to the group — S-44', () => {
    const source = text(`  start: { action: notify, message: s, next: first }
  first: { action: notify, message: one }
  second: { action: notify, message: two }
  third: { action: notify, message: three }
`);
    const after = edited(source, {
      kind: 'wrap',
      names: ['third', 'first', 'second'],
      group: 'again',
      action: 'repeat',
    });
    const steps = stepsOf(after);

    expect(Object.keys(steps)).toEqual(['start', 'again']);
    expect(steps['start']?.['next']).toBe('again');
    expect(steps['again']).toMatchObject({
      action: 'repeat',
      until: { 'steps.third.status': { equals: 'completed' } },
    });
    expect(Object.keys(steps['again']?.['steps'] as object)).toEqual(['first', 'second', 'third']);
  });

  it('wraps in a foreach with the items to fill', () => {
    const after = edited(CHAIN, {
      kind: 'wrap',
      names: ['second'],
      group: 'each',
      action: 'foreach',
    });
    expect(stepsOf(after)['each']).toMatchObject({ action: 'foreach', items: ['first', 'second'] });
  });

  it('refuses steps that are not a run — S-45', () => {
    expect(
      applyOperation(CHAIN, {
        kind: 'wrap',
        names: ['first', 'third'],
        group: 'g',
        action: 'repeat',
      }),
    ).toEqual({ kind: 'refused', reason: 'notContiguous' });
  });
});

describe('steps copied and pasted — plan 40, B-10, D-09', () => {
  it('copies steps as a fragment, in the order of the text, dedented', () => {
    const fragment = copySteps(CHAIN, ['third', 'first']);

    expect(fragment?.split('\n')[0]).toBe('# remote-claude/workflow-steps@1');
    expect(Object.keys(parse(fragment ?? '') as object)).toEqual(['first', 'third']);
    expect(copySteps(CHAIN, ['nobody'])).toBeNull();
  });

  it('pastes into the same workflow with both renamed, the link between them kept — S-47', () => {
    const source = text(`  first: { action: notify, message: one, next: second }
  second: { action: notify, message: two }
`);
    const fragment = copySteps(source, ['first', 'second']) ?? '';
    const after = edited(source, { kind: 'paste', fragment, after: null });
    const steps = stepsOf(after);

    expect(Object.keys(steps)).toEqual(['first', 'second', 'first-2', 'second-2']);
    expect(steps['first-2']?.['next']).toBe('second-2');
  });

  it('cuts a `next` to a step it did not copy — S-48', () => {
    const source = text(`  first: { action: notify, message: one }
  second:
    action: notify
    message: two
    next: first
`);
    const fragment = copySteps(source, ['second']) ?? '';
    const after = edited(text('  other: { action: notify, message: o }\n'), {
      kind: 'paste',
      fragment,
      after: 'other',
    });

    expect(stepsOf(after)['second']).toEqual({ action: 'notify', message: 'two' });
  });

  it('refuses what is not steps, the text untouched — S-49, S-50', () => {
    for (const fragment of ['just words', 'a: 1', 'a: { message: no action }', '[1, 2]', 'a: {']) {
      expect(applyOperation(CHAIN, { kind: 'paste', fragment, after: null })).toEqual({
        kind: 'refused',
        reason: 'notSteps',
      });
    }
  });

  it('gives each paste of the same fragment its own names — S-52', () => {
    const fragment = copySteps(CHAIN, ['first']) ?? '';
    const once = edited(CHAIN, { kind: 'paste', fragment, after: null });
    const twice = edited(once, { kind: 'paste', fragment, after: null });

    expect(Object.keys(stepsOf(twice))).toEqual(['first', 'second', 'third', 'first-2', 'first-3']);
  });

  it('renames a session and a template that name a step it renamed', () => {
    const read = readFragment(
      'work:\n  action: session.start\n  workspace: .\n  prompt: p\n  permissions: ask-human\ntell:\n  action: session.prompt\n  session: work\n  prompt: "{{ steps.work.output }}"\n',
      new Set(['work']),
    );

    expect(read?.names).toEqual(['work-2', 'tell']);
    expect(read?.text).toContain('session: work-2');
    expect(read?.text).toContain('steps.work-2.output');
  });
});

describe('the notes of the canvas — plan 40, B-12, D-01', () => {
  it('adds a note in `layout.$notes`, the block made when there is none — S-58', () => {
    const after = edited(CHAIN, { kind: 'addNote', id: 'n1', x: 10.4, y: 20.6 });

    expect((parse(after) as { layout: unknown }).layout).toEqual({
      $notes: [{ id: 'n1', x: 10, y: 21, text: '' }],
    });
    expect(after.startsWith(CHAIN)).toBe(true);
  });

  it('edits, moves and removes a note, only in its own lines — S-60', () => {
    const noted = edited(`${CHAIN}layout:\n  first: { x: 1, y: 2 }\n`, {
      kind: 'addNote',
      id: 'n1',
      x: 0,
      y: 0,
    });
    const written = edited(noted, { kind: 'editNote', id: 'n1', text: 'check the ceiling\nsoon' });
    const moved = edited(written, { kind: 'moveNote', id: 'n1', x: 5, y: 6 });
    const layout = (parse(moved) as { layout: Record<string, unknown> }).layout;

    expect(layout['first']).toEqual({ x: 1, y: 2 });
    expect(layout['$notes']).toEqual([{ id: 'n1', x: 5, y: 6, text: 'check the ceiling\nsoon' }]);

    const removed = edited(moved, { kind: 'removeNote', id: 'n1' });
    expect((parse(removed) as { layout: Record<string, unknown> }).layout).toEqual({
      first: { x: 1, y: 2 },
    });
  });

  it('refuses the 51st note, and a note that is not there — S-62', () => {
    const notes = Array.from(
      { length: 50 },
      (_, index) => `{ id: n${String(index)}, x: 0, y: 0, text: t }`,
    );
    const full = `${CHAIN}layout:\n  $notes: [${notes.join(', ')}]\n`;

    expect(applyOperation(full, { kind: 'addNote', id: 'n50', x: 0, y: 0 })).toEqual({
      kind: 'refused',
      reason: 'tooManyNotes',
    });
    expect(applyOperation(CHAIN, { kind: 'editNote', id: 'gone', text: 't' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
  });

  it('sets and takes out the direction of the drawing', () => {
    const right = edited(CHAIN, { kind: 'setLayout', key: '$direction', value: 'right' });
    expect((parse(right) as { layout: unknown }).layout).toEqual({ $direction: 'right' });

    const down = edited(right, { kind: 'setLayout', key: '$direction', value: undefined });
    expect((parse(down) as { layout?: unknown }).layout).toBeUndefined();
    expect(down).toBe(CHAIN);
    expect(
      applyOperation(CHAIN, { kind: 'setLayout', key: '$direction', value: undefined }),
    ).toEqual({
      kind: 'unchanged',
    });
  });
});

describe('the edges of the gestures — plan 40, coverage of every way', () => {
  const FLOW = `${HEAD}steps: { a: { action: notify, message: m }, b: { action: notify, message: n } }\n`;

  it('takes the way of an exhaustion, and refuses a list written inline', () => {
    const source = text(`  first:
    action: notify
    message: one
    onExhausted: { goto: third }
  third: { action: notify, message: three }
`);
    const after = edited(source, {
      ...INSERT,
      from: 'first',
      to: 'third',
      link: 'exhausted',
      branch: null,
    });
    expect(stepsOf(after)['first']?.['onExhausted']).toEqual({ goto: 'check' });

    for (const from of ['a', '$trigger']) {
      expect(
        applyOperation(FLOW, { ...INSERT, from, to: 'b', link: 'next', branch: null }),
      ).toEqual({ kind: 'refused', reason: 'notFound' });
    }
    expect(applyOperation(FLOW, { kind: 'duplicate', name: 'a', as: 'a-2' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    expect(
      applyOperation(FLOW, {
        kind: 'paste',
        fragment: 'c: { action: notify, message: c }',
        after: null,
      }),
    ).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    expect(
      applyOperation(FLOW, { kind: 'wrap', names: ['a'], group: 'g', action: 'repeat' }),
    ).toEqual({
      kind: 'refused',
      reason: 'notContiguous',
    });
  });

  it('refuses a name taken for a copy and for a group', () => {
    expect(applyOperation(CHAIN, { kind: 'duplicate', name: 'first', as: 'second' })).toEqual({
      kind: 'refused',
      reason: 'nameTaken',
    });
    expect(applyOperation(CHAIN, { kind: 'duplicate', name: 'nobody', as: 'fresh' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    expect(
      applyOperation(CHAIN, { kind: 'wrap', names: ['first'], group: 'second', action: 'repeat' }),
    ).toEqual({ kind: 'refused', reason: 'nameTaken' });
  });

  it('takes out the `next` of a step that pointed at the last one, and a branchy one leaves no way on', () => {
    const toLast = text(`  first: { action: notify, message: one, next: last }
  middle: { action: notify, message: m }
  last: { action: notify, message: l }
`);
    expect(
      stepsOf(edited(toLast, { kind: 'removeSteps', names: ['last'] }))['first']?.['next'],
    ).toBeUndefined();

    const branchy = text(`  first: { action: notify, message: one, next: gone }
  gone:
    action: notify
    message: g
    next:
      - when: { inputs.ok: { equals: true } }
        goto: first
      - goto: kept
  kept: { action: notify, message: k }
`);
    expect(
      stepsOf(edited(branchy, { kind: 'removeSteps', names: ['gone'] }))['first']?.['next'],
    ).toBeUndefined();
  });

  it('pastes after the last step when the one asked is not there, groups and all', () => {
    const fragment = `${STEPS_FRAGMENT}\nloop:\n  action: repeat\n  until: { steps.inner.status: { equals: completed } }\n  steps:\n    inner: { action: notify, message: i }\n`;
    const after = edited(CHAIN, { kind: 'paste', fragment, after: 'nobody' });
    expect(Object.keys(stepsOf(after)).at(-1)).toBe('loop');
    expect(readFragment(fragment, new Set(['inner']))?.names).toEqual(['loop', 'inner-2']);
  });

  it('writes the notes over a `layout` that is no map, and leaves the other keys when the last note goes', () => {
    const broken = `${CHAIN}layout: []\n`;
    const written = edited(broken, { kind: 'addNote', id: 'n1', x: 0, y: 0 });
    expect((parse(written) as { layout: unknown }).layout).toEqual({
      $notes: [{ id: 'n1', x: 0, y: 0, text: '' }],
    });
    expect(
      applyOperation(broken, { kind: 'setLayout', key: '$direction', value: undefined }),
    ).toEqual({
      kind: 'unchanged',
    });
    expect(applyOperation(CHAIN, { kind: 'removeNote', id: 'n1' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
  });

  it('copies nothing of a text that does not read, nor a step inside a group copied with it', () => {
    expect(copySteps('steps: [', ['a'])).toBeNull();
    const grouped = text(`  loop:
    action: repeat
    until: { steps.inner.status: { equals: completed } }
    steps:
      inner: { action: notify, message: i }
`);
    const fragment = copySteps(grouped, ['loop', 'inner']) ?? '';
    expect(fragment.match(/inner:/g)).toHaveLength(1);
    expect(isRun('steps: [', ['a'])).toBe(false);
    expect(isRun(CHAIN, ['first', 'second'])).toBe(true);
  });
});
