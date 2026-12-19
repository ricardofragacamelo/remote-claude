import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import {
  applyOperation,
  freshName,
  inline,
  readable,
  referencesTo,
} from '@/features/workflow-editor/lib/workflow-document';
import type { DocumentOperation } from '@/features/workflow-editor/lib/workflow-document';

/**
 * A text with everything a careless rewrite loses (R-02): a comment on top, above a step, on the line
 * of a field and at the end; the three quote styles; a `|` and a `>` block.
 */
const TEXT = `# Review in batches — written by hand
format: remote-claude/workflow@1
name: 'Review it'
trigger: { on: manual }
steps:
  # the first look
  check:
    action: notify
    message: "say {{ inputs.topic }}" # said aloud
    maxVisits: 3
  fix:
    action: session.start
    workspace: /srv/app
    permissions: ask-human
    prompt: |
      Fix what {{ steps.check.output.summary }} says.
      Keep it short.
    next: check
  done:
    action: notify
    message: >
      All done
      for today.
    onError: { goto: check }
# the end
`;

function edited(text: string, op: DocumentOperation): string {
  const result = applyOperation(text, op);
  if (result.kind !== 'edited') {
    throw new Error(`expected an edit, got ${JSON.stringify(result)}`);
  }
  return result.text;
}

/** The lines of [before] that are not in [after], and the other way round — the diff, line by line. */
function changedLines(before: string, after: string): { gone: string[]; added: string[] } {
  const a = before.split('\n');
  const b = after.split('\n');
  return {
    gone: a.filter((line) => !b.includes(line)),
    added: b.filter((line) => !a.includes(line)),
  };
}

const KEPT = [
  '# Review in batches — written by hand',
  "name: 'Review it'",
  '  # the first look',
  '    message: "say {{ inputs.topic }}" # said aloud',
  '    prompt: |',
  '      Fix what {{ steps.check.output.summary }} says.',
  '    message: >',
  '      All done',
  '# the end',
];

function keepsEverything(after: string): void {
  for (const line of KEPT) {
    expect(after).toContain(line);
  }
}

describe('a step added — plan 36, B-11', () => {
  it('goes after the one named, and the text before and after it comes back byte for byte — S-47', () => {
    const after = edited(TEXT, {
      kind: 'addStep',
      name: 'tell',
      action: 'notify',
      after: 'check',
      fields: { message: 'hi' },
    });

    const at = TEXT.indexOf('  fix:');
    expect(after.slice(0, at)).toBe(TEXT.slice(0, at));
    expect(after.slice(at)).toBe(`  tell:\n    action: notify\n    message: hi\n${TEXT.slice(at)}`);
    expect(Object.keys(parse(after).steps)).toEqual(['check', 'tell', 'fix', 'done']);
  });

  it('goes first with no step to go after, and at the end after the last', () => {
    const first = edited(TEXT, {
      kind: 'addStep',
      name: 'start',
      action: 'wait',
      after: null,
    });
    expect(Object.keys(parse(first).steps)).toEqual(['start', 'check', 'fix', 'done']);
    const last = edited(TEXT, {
      kind: 'addStep',
      name: 'last',
      action: 'wait',
      after: 'done',
    });
    expect(Object.keys(parse(last).steps)).toEqual(['check', 'fix', 'done', 'last']);
    keepsEverything(last);
  });

  it('is the first step of a text with none, and the text becomes a valid one-step workflow — S-56', () => {
    const empty = 'format: remote-claude/workflow@1\nname: x\ntrigger: { on: manual }\n';
    const after = edited(empty, {
      kind: 'addStep',
      name: 'only',
      action: 'notify',
      after: null,
      fields: { message: 'm' },
    });
    expect(parse(after)).toEqual({
      format: 'remote-claude/workflow@1',
      name: 'x',
      trigger: { on: 'manual' },
      steps: { only: { action: 'notify', message: 'm' } },
    });
    const flowEmpty = edited(`${empty}steps: {}\nlayout: {}\n`, {
      kind: 'addStep',
      name: 'only',
      action: 'notify',
      after: null,
    });
    expect(parse(flowEmpty).steps).toEqual({ only: { action: 'notify' } });
    const beforeLayout = edited(`${empty}layout:\n  a: { x: 1, y: 2 }\n`, {
      kind: 'addStep',
      name: 'only',
      action: 'notify',
      after: null,
    });
    expect(Object.keys(parse(beforeLayout))).toEqual([
      'format',
      'name',
      'trigger',
      'steps',
      'layout',
    ]);
  });

  it('goes into a group with the indentation of the group — S-54', () => {
    const grouped = `format: x\nsteps:\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      one: { action: notify, message: m }\n`;
    const after = edited(grouped, {
      kind: 'addStep',
      name: 'two',
      action: 'wait',
      after: 'one',
      group: 'each',
    });
    expect(parse(after).steps.each.steps).toEqual({
      one: { action: 'notify', message: 'm' },
      two: { action: 'wait' },
    });
  });

  it('is refused with a name taken, empty, reserved or not a name — S-52', () => {
    for (const [name, reason] of [
      ['fix', 'nameTaken'],
      ['  ', 'nameEmpty'],
      ['$end', 'nameReserved'],
      ['Bad Name', 'nameInvalid'],
    ] as const) {
      expect(
        applyOperation(TEXT, {
          kind: 'addStep',
          name,
          action: 'notify',
          after: null,
        }),
      ).toEqual({ kind: 'refused', reason });
    }
    expect(
      applyOperation(TEXT, {
        kind: 'addStep',
        name: 'x',
        action: 'notify',
        after: 'nope',
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
    expect(
      applyOperation(TEXT, {
        kind: 'addStep',
        name: 'x',
        action: 'notify',
        after: null,
        group: 'nope',
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
  });
});

describe('comments and quotes — plan 36, R-02', () => {
  const operations: readonly DocumentOperation[] = [
    { kind: 'addStep', name: 'tell', action: 'notify', after: 'fix' },
    { kind: 'removeStep', name: 'done' },
    { kind: 'link', from: 'done', to: 'fix' },
    { kind: 'setField', step: 'check', field: 'maxVisits', value: 5 },
    { kind: 'position', node: 'fix', x: 10, y: 20 },
  ];

  it('survive adding, moving, linking and removing steps — S-48, S-49', () => {
    for (const op of operations) {
      const after = edited(TEXT, op);
      for (const line of KEPT.filter(
        (each) =>
          op.kind !== 'removeStep' || (!each.includes('All done') && !each.includes('message: >')),
      )) {
        expect(after, `${op.kind}: ${line}`).toContain(line);
      }
    }
  });
});

describe('links — plan 36, B-11, B-16', () => {
  it('writes next on a step with none, and makes branches of one that has, before the otherwise — S-50', () => {
    const first = edited(TEXT, { kind: 'link', from: 'check', to: 'done' });
    expect(parse(first).steps.check.next).toBe('done');
    expect(changedLines(TEXT, first)).toEqual({
      gone: [],
      added: ['    next: done'],
    });

    const branched = edited(TEXT, { kind: 'link', from: 'fix', to: 'done' });
    expect(parse(branched).steps.fix.next).toEqual([{ when: {}, goto: 'done' }, { goto: 'check' }]);

    expect(applyOperation(branched, { kind: 'link', from: 'fix', to: 'done' })).toEqual({
      kind: 'unchanged',
    });
  });

  it('puts a new branch before the otherwise of a block list, and refuses one after it — S-79', () => {
    const list = TEXT.replace(
      '    next: check\n',
      '    next:\n      - when: { inputs.a: { equals: 1 } }\n        goto: done\n      - goto: check\n',
    );
    expect(applyOperation(list, { kind: 'link', from: 'fix', to: 'done' })).toEqual({
      kind: 'unchanged',
    });
    const withNew = edited(list.replace('    workspace', '    maxVisits: 2\n    workspace'), {
      kind: 'link',
      from: 'fix',
      to: 'fix',
    });
    expect(parse(withNew).steps.fix.next).toEqual([
      { when: { 'inputs.a': { equals: 1 } }, goto: 'done' },
      { when: {}, goto: 'fix' },
      { goto: 'check' },
    ]);
    expect(applyOperation(list, { kind: 'link', from: 'fix', to: 'check', at: 2 })).toEqual({
      kind: 'unchanged',
    });
    expect(
      applyOperation(list.replace('goto: check', 'goto: done'), {
        kind: 'link',
        from: 'fix',
        to: 'check',
        at: 2,
      }),
    ).toEqual({ kind: 'refused', reason: 'afterOtherwise' });
  });

  it('asks for the visits before a step links to itself — S-79', () => {
    expect(applyOperation(TEXT, { kind: 'link', from: 'done', to: 'done' })).toEqual({
      kind: 'refused',
      reason: 'needsMaxVisits',
    });
    expect(parse(edited(TEXT, { kind: 'link', from: 'check', to: 'check' })).steps.check.next).toBe(
      'check',
    );
  });

  it('takes the only way out back to the next of the list, and a branch out of the list — S-80', () => {
    const unlinked = edited(TEXT, { kind: 'unlink', from: 'fix', to: 'check' });
    expect(parse(unlinked).steps.fix.next).toBeUndefined();
    expect(changedLines(TEXT, unlinked)).toEqual({
      gone: ['    next: check'],
      added: [],
    });

    const branched = edited(TEXT, { kind: 'link', from: 'fix', to: 'done' });
    expect(
      parse(edited(branched, { kind: 'unlink', from: 'fix', to: 'done' })).steps.fix.next,
    ).toBe('check');
    expect(
      parse(edited(TEXT, { kind: 'unlink', from: 'done', to: 'check' })).steps.done.onError,
    ).toBeUndefined();
    expect(applyOperation(TEXT, { kind: 'unlink', from: 'check', to: 'fix' })).toEqual({
      kind: 'unchanged',
    });
  });

  it('writes the condition of a branch — S-78', () => {
    const branched = edited(TEXT, { kind: 'link', from: 'fix', to: 'done' });
    const after = edited(branched, {
      kind: 'setCondition',
      step: 'fix',
      branch: 0,
      when: { all: [{ 'steps.check.output.ok': { equals: true } }] },
    });
    expect(parse(after).steps.fix.next[0].when).toEqual({
      all: [{ 'steps.check.output.ok': { equals: true } }],
    });
    expect(
      applyOperation(after, {
        kind: 'setCondition',
        step: 'fix',
        branch: 9,
        when: {},
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
  });
});

describe('rename — plan 36, D-10', () => {
  it('renames the step and every next, goto, onError and template path that names it, in one edit — S-51', () => {
    const after = edited(TEXT, {
      kind: 'rename',
      from: 'check',
      to: 'verify-batch',
    });
    const doc = parse(after);
    expect(Object.keys(doc.steps)).toEqual(['verify-batch', 'fix', 'done']);
    expect(doc.steps.fix.next).toBe('verify-batch');
    expect(doc.steps.done.onError).toEqual({ goto: 'verify-batch' });
    expect(doc.steps.fix.prompt).toContain('{{ steps.verify-batch.output.summary }}');
    expect(changedLines(TEXT, after).gone).toEqual([
      '  check:',
      '      Fix what {{ steps.check.output.summary }} says.',
      '    next: check',
      '    onError: { goto: check }',
    ]);
  });

  it('refuses a name taken, empty or reserved without touching the text — S-52', () => {
    expect(applyOperation(TEXT, { kind: 'rename', from: 'check', to: 'fix' })).toEqual({
      kind: 'refused',
      reason: 'nameTaken',
    });
    expect(applyOperation(TEXT, { kind: 'rename', from: 'check', to: '' })).toEqual({
      kind: 'refused',
      reason: 'nameEmpty',
    });
    expect(applyOperation(TEXT, { kind: 'rename', from: 'check', to: '$fail' })).toEqual({
      kind: 'refused',
      reason: 'nameReserved',
    });
    expect(applyOperation(TEXT, { kind: 'rename', from: 'nope', to: 'new' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    expect(applyOperation(TEXT, { kind: 'rename', from: 'check', to: 'check' })).toEqual({
      kind: 'unchanged',
    });
  });

  it('renames the entry of the layout block too', () => {
    const laid = edited(TEXT, { kind: 'position', node: 'check', x: 1, y: 2 });
    expect(parse(edited(laid, { kind: 'rename', from: 'check', to: 'first' })).layout).toEqual({
      first: { x: 1, y: 2 },
    });
  });
});

describe('remove — plan 36, D-10', () => {
  it('lists the steps that point at it, and removing leaves them as they are — S-53', () => {
    expect(referencesTo(TEXT, 'check')).toEqual(['fix', 'done']);
    expect(referencesTo(TEXT, 'fix')).toEqual([]);
    expect(referencesTo('a: [', 'x')).toEqual([]);

    const after = edited(TEXT, { kind: 'removeStep', name: 'check' });
    expect(Object.keys(parse(after).steps)).toEqual(['fix', 'done']);
    expect(parse(after).steps.fix.next).toBe('check');
    expect(after.startsWith('# Review in batches')).toBe(true);
    expect(applyOperation(TEXT, { kind: 'removeStep', name: 'nope' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
  });

  it('takes its entry out of the layout block', () => {
    const laid = edited(TEXT, { kind: 'position', node: 'done', x: 1, y: 2 });
    expect(parse(edited(laid, { kind: 'removeStep', name: 'done' })).layout).toBeNull();
  });
});

describe('fields — plan 36, B-15', () => {
  it('changes only the value of the field, and adds or takes one out — S-71', () => {
    const after = edited(TEXT, {
      kind: 'setField',
      step: 'fix',
      field: 'workspace',
      value: '/srv/other app',
    });
    expect(changedLines(TEXT, after)).toEqual({
      gone: ['    workspace: /srv/app'],
      added: ['    workspace: /srv/other app'],
    });
    const added = edited(TEXT, {
      kind: 'setField',
      step: 'check',
      field: 'severity',
      value: 'success',
    });
    expect(changedLines(TEXT, added)).toEqual({
      gone: [],
      added: ['    severity: success'],
    });
    const taken = edited(TEXT, {
      kind: 'setField',
      step: 'check',
      field: 'maxVisits',
      value: undefined,
    });
    expect(changedLines(TEXT, taken)).toEqual({
      gone: ['    maxVisits: 3'],
      added: [],
    });
    expect(
      applyOperation(TEXT, {
        kind: 'setField',
        step: 'check',
        field: 'maxVisits',
        value: 3,
      }),
    ).toEqual({ kind: 'unchanged' });
    expect(
      applyOperation(TEXT, {
        kind: 'setField',
        step: 'check',
        field: 'nothing',
        value: undefined,
      }),
    ).toEqual({ kind: 'unchanged' });
    expect(
      applyOperation(TEXT, {
        kind: 'setField',
        step: 'nope',
        field: 'x',
        value: 1,
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
  });

  it('edits a step written as a flow map in place', () => {
    const flow = 'steps:\n  a: { action: notify, message: m }\n';
    expect(
      edited(flow, {
        kind: 'setField',
        step: 'a',
        field: 'severity',
        value: 'info',
      }),
    ).toBe('steps:\n  a: { action: notify, message: m, severity: info }\n');
    expect(
      edited(flow, {
        kind: 'setField',
        step: 'a',
        field: 'message',
        value: undefined,
      }),
    ).toBe('steps:\n  a: { action: notify }\n');
    expect(
      edited(flow, {
        kind: 'setField',
        step: 'a',
        field: 'action',
        value: undefined,
      }),
    ).toBe('steps:\n  a: { message: m }\n');
  });
});

describe('the layout block — plan 36, B-17', () => {
  it('is made at the end when there is none, and updated in place when there is — S-55', () => {
    const first = edited(TEXT, {
      kind: 'position',
      node: 'fix',
      x: 10.4,
      y: 20,
    });
    expect(first).toBe(`${TEXT}layout:\n  fix: { x: 10, y: 20 }\n`);
    const second = edited(first, {
      kind: 'position',
      node: 'fix',
      x: 30,
      y: 40,
    });
    expect(second).toBe(`${TEXT}layout:\n  fix: { x: 30, y: 40 }\n`);
    const third = edited(second, {
      kind: 'position',
      node: 'done',
      x: 1,
      y: 2,
    });
    expect(parse(third).layout).toEqual({
      fix: { x: 30, y: 40 },
      done: { x: 1, y: 2 },
    });
    expect(edited('a: 1', { kind: 'position', node: 'n', x: 1, y: 2 })).toBe(
      'a: 1\nlayout:\n  n: { x: 1, y: 2 }\n',
    );
    expect(
      parse(edited('a: 1\nlayout:\n', { kind: 'position', node: 'n', x: 1, y: 2 })).layout,
    ).toEqual({ n: { x: 1, y: 2 } });
  });

  it('writes nothing the second time the same position is given — S-57', () => {
    const once = edited(TEXT, { kind: 'position', node: 'fix', x: 10, y: 20 });
    expect(applyOperation(once, { kind: 'position', node: 'fix', x: 10, y: 20 })).toEqual({
      kind: 'unchanged',
    });
  });

  it('is taken out by "rearrange", and twice changes nothing the second time — S-81, S-82', () => {
    const laid = edited(TEXT, { kind: 'position', node: 'fix', x: 10, y: 20 });
    const cleared = edited(laid, { kind: 'clearLayout' });
    expect(cleared).toBe(TEXT);
    expect(applyOperation(cleared, { kind: 'clearLayout' })).toEqual({
      kind: 'unchanged',
    });
  });
});

describe('moving into a group — plan 36, S-54', () => {
  const grouped = `steps:\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      one:\n        action: notify\n        message: m\n  loose:\n    action: wait\n    for: 1m\n`;

  it('moves the block into the steps of the group, indented for there, and back out', () => {
    const inside = edited(grouped, {
      kind: 'moveInto',
      name: 'loose',
      group: 'each',
    });
    expect(parse(inside).steps).toEqual({
      each: {
        action: 'foreach',
        items: ['a'],
        steps: {
          one: { action: 'notify', message: 'm' },
          loose: { action: 'wait', for: '1m' },
        },
      },
    });
    const outside = edited(inside, {
      kind: 'moveInto',
      name: 'one',
      group: null,
    });
    expect(Object.keys(parse(outside).steps)).toEqual(['each', 'one']);
    expect(Object.keys(parse(outside).steps.each.steps)).toEqual(['loose']);
    expect(applyOperation(grouped, { kind: 'moveInto', name: 'loose', group: null })).toEqual({
      kind: 'unchanged',
    });
    expect(
      applyOperation(grouped, {
        kind: 'moveInto',
        name: 'nope',
        group: 'each',
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
  });
});

describe('the helpers of the editor', () => {
  it('suggests a name no step has — S-76', () => {
    expect(freshName(TEXT, 'notify')).toBe('notify');
    expect(freshName(TEXT.replace('  done:', '  notify:'), 'notify')).toBe('notify-2');
    expect(freshName('steps:\n  notify: {}\n  notify-2: {}\n', 'notify')).toBe('notify-3');
    expect(freshName(TEXT, 'session.start')).toBe('session-start');
    expect(freshName('a: [', '...')).toBe('step');
  });

  it('says whether a text reads, and refuses to edit one that does not — S-63', () => {
    expect(readable(TEXT)).toBe(true);
    expect(readable('steps:\n  a: [\n')).toBe(false);
    expect(applyOperation('steps:\n  a: [\n', { kind: 'clearLayout' })).toEqual({
      kind: 'refused',
      reason: 'unreadable',
    });
  });

  it('writes a value on one line, quoted where plain would read as something else', () => {
    expect(inline('plain')).toBe('plain');
    expect(inline('a: b')).toBe('"a: b"');
    expect(inline({ x: 1 })).toBe('{ x: 1 }');
    expect(inline(['a', 'b'])).toBe('[ a, b ]');
  });
});

describe('texts written in flow style, and the edges of a file — plan 36, R-02', () => {
  const FLOW =
    'steps: { a: { action: notify, message: m }, b: { action: notify, message: n } }\nlayout: { a: { x: 1, y: 2 }, b: { x: 3, y: 4 } }';

  it('removes a step of a flow map, and its entry of a flow layout, with their commas', () => {
    const first = edited(FLOW, { kind: 'removeStep', name: 'a' });
    expect(parse(first)).toEqual({
      steps: { b: { action: 'notify', message: 'n' } },
      layout: { b: { x: 3, y: 4 } },
    });
    const last = edited(FLOW, { kind: 'removeStep', name: 'b' });
    expect(parse(last)).toEqual({
      steps: { a: { action: 'notify', message: 'm' } },
      layout: { a: { x: 1, y: 2 } },
    });
  });

  it('adds a key to an empty flow map', () => {
    expect(
      edited('steps:\n  a: {}\n', {
        kind: 'setField',
        step: 'a',
        field: 'action',
        value: 'wait',
      }),
    ).toBe('steps:\n  a: { action: wait }\n');
  });

  it('links a flow-style step, and puts a branch into a flow list before its otherwise', () => {
    const flow =
      'steps:\n  a: { action: notify, message: m, next: b }\n  b: { action: notify, message: m }\n  c: { action: notify, message: m }\n';
    const branched = edited(flow, { kind: 'link', from: 'a', to: 'c' });
    expect(parse(branched).steps.a.next).toEqual([{ when: {}, goto: 'c' }, { goto: 'b' }]);

    const list =
      'steps:\n  a: { action: notify, message: m, next: [{ when: { inputs.x: { equals: 1 } }, goto: b }, { goto: c }] }\n  b: { action: notify, message: m }\n  c: { action: notify, message: m }\n  d: { action: notify, message: m }\n';
    expect(parse(edited(list, { kind: 'link', from: 'a', to: 'd' })).steps.a.next).toEqual([
      { when: { 'inputs.x': { equals: 1 } }, goto: 'b' },
      { when: {}, goto: 'd' },
      { goto: 'c' },
    ]);
    const open = list.replace(', { goto: c }', '');
    expect(parse(edited(open, { kind: 'link', from: 'a', to: 'd' })).steps.a.next).toEqual([
      { when: { 'inputs.x': { equals: 1 } }, goto: 'b' },
      { when: {}, goto: 'd' },
    ]);
  });

  it('appends a branch to a block list with no otherwise', () => {
    const list =
      'steps:\n  a:\n    action: notify\n    message: m\n    next:\n      - when: { inputs.x: { equals: 1 } }\n        goto: b\n  b: { action: notify, message: m }\n  c: { action: notify, message: m }\n';
    expect(parse(edited(list, { kind: 'link', from: 'a', to: 'c' })).steps.a.next).toEqual([
      { when: { 'inputs.x': { equals: 1 } }, goto: 'b' },
      { when: {}, goto: 'c' },
    ]);
  });

  it('turns a failure into the otherwise of new branches, and refuses a link to or from no step', () => {
    const failing =
      'steps:\n  a: { action: notify, message: m, next: { fail: no } }\n  b: { action: notify, message: m }\n';
    expect(parse(edited(failing, { kind: 'link', from: 'a', to: 'b' })).steps.a.next).toEqual([
      { when: {}, goto: 'b' },
      { fail: 'no' },
    ]);
    expect(applyOperation(failing, { kind: 'link', from: 'a', to: 'nope' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    expect(applyOperation(failing, { kind: 'link', from: 'nope', to: 'a' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    expect(applyOperation(failing, { kind: 'unlink', from: 'nope', to: 'a' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
  });

  it('keeps branches that still have a condition, and writes back a lone failure', () => {
    const three =
      'steps:\n  a:\n    action: notify\n    message: m\n    next:\n      - when: { inputs.x: { equals: 1 } }\n        goto: b\n      - when: { inputs.x: { equals: 2 } }\n        goto: c\n      - fail: none\n  b: { action: notify, message: m }\n  c: { action: notify, message: m }\n';
    expect(parse(edited(three, { kind: 'unlink', from: 'a', to: 'b' })).steps.a.next).toEqual([
      { when: { 'inputs.x': { equals: 2 } }, goto: 'c' },
      { fail: 'none' },
    ]);
    const two = edited(three, { kind: 'unlink', from: 'a', to: 'b' });
    expect(parse(edited(two, { kind: 'unlink', from: 'a', to: 'c' })).steps.a.next).toEqual({
      fail: 'none',
    });
    const only =
      'steps:\n  a:\n    action: notify\n    message: m\n    next:\n      - goto: b\n  b: { action: notify, message: m }\n';
    expect(
      parse(edited(only, { kind: 'unlink', from: 'a', to: 'b' })).steps.a.next,
    ).toBeUndefined();
  });

  it('writes over a layout that is no map, and refuses a text whose top is no map', () => {
    expect(
      parse(
        edited('a: 1\nlayout: none\n', {
          kind: 'position',
          node: 'n',
          x: 1,
          y: 2,
        }),
      ).layout,
    ).toEqual({
      n: { x: 1, y: 2 },
    });
    expect(applyOperation('- a\n- b\n', { kind: 'clearLayout' })).toEqual({
      kind: 'refused',
      reason: 'unreadable',
    });
  });

  it('adds a step at the end of a text with no last newline, and moves the last step of one', () => {
    const bare = 'steps:\n  a: { action: notify, message: m }';
    expect(edited(bare, { kind: 'addStep', name: 'b', action: 'wait', after: 'a' })).toBe(
      'steps:\n  a: { action: notify, message: m }\n  b:\n    action: wait\n',
    );
    const grouped =
      'steps:\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      one: { action: notify, message: m }\n  last: { action: wait, for: 1m }';
    expect(
      Object.keys(
        parse(edited(grouped, { kind: 'moveInto', name: 'last', group: 'each' })).steps.each.steps,
      ),
    ).toEqual(['one', 'last']);
  });

  it('finds no step inside a step that holds no map, and renames the references of a list', () => {
    const odd =
      'steps:\n  a: x\n  b:\n    action: notify\n    message: m\n    next: [{ goto: a }]\n';
    expect(referencesTo(odd, 'a')).toEqual(['b']);
    expect(
      applyOperation(odd, {
        kind: 'setField',
        step: 'a',
        field: 'k',
        value: 1,
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
    expect(parse(edited(odd, { kind: 'rename', from: 'a', to: 'z' })).steps.b.next).toEqual([
      { goto: 'z' },
    ]);
  });
});

describe('the certain corrections — plan 39, B-15', () => {
  const edited = (op: DocumentOperation): string => {
    const result = applyOperation(TEXT, op);
    expect(result.kind).toBe('edited');
    return result.kind === 'edited' ? result.text : '';
  };

  it('adds a missing field with its value, keeping every comment — S-73', () => {
    const text = edited({
      kind: 'fix',
      fix: { kind: 'addField', path: 'steps.check', field: 'title', value: '"Look"' },
    });
    expect(text).toContain('# said aloud');
    expect(text).toContain('# the first look');
    expect((parse(text) as { steps: { check: { title: string } } }).steps.check.title).toBe('Look');
  });

  it('adds a block value on one line, readable again — S-73', () => {
    const text = edited({
      kind: 'fix',
      fix: {
        kind: 'addField',
        path: 'steps.done',
        field: 'questions',
        value: '- id: choice\n  kind: confirm',
      },
    });
    expect(
      (parse(text) as { steps: { done: { questions: unknown[] } } }).steps.done.questions,
    ).toEqual([{ id: 'choice', kind: 'confirm' }]);
  });

  it('removes a field the format does not know, and sets the format at the top — S-73', () => {
    const without = edited({
      kind: 'fix',
      fix: { kind: 'removeField', path: 'steps.check', field: 'maxVisits', value: null },
    });
    expect(without).not.toContain('maxVisits');
    const format = applyOperation(TEXT.replace('workflow@1', 'workflow@0'), {
      kind: 'fix',
      fix: { kind: 'setFormat', path: '', field: 'format', value: 'remote-claude/workflow@1' },
    });
    expect(format.kind === 'edited' && format.text).toContain('format: remote-claude/workflow@1');
  });

  it('applies every correction as one result — S-74', () => {
    const text = edited({
      kind: 'fixAll',
      fixes: [
        { kind: 'addField', path: 'steps.check', field: 'title', value: 'Look' },
        { kind: 'removeField', path: 'steps.fix', field: 'next', value: null },
        { kind: 'addField', path: 'steps.nowhere', field: 'x', value: '1' },
      ],
    });
    expect(text).toContain('    title: Look');
    expect(text).not.toContain('    next: check');
  });

  it('refuses a correction whose map is gone, or of a kind it does not know — S-75, S-08', () => {
    expect(
      applyOperation(TEXT, {
        kind: 'fix',
        fix: { kind: 'addField', path: 'steps.nowhere', field: 'x', value: '1' },
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
    expect(
      applyOperation(TEXT, {
        kind: 'fix',
        fix: { kind: 'guess', path: 'steps.check', field: 'x', value: '1' } as never,
      }),
    ).toEqual({ kind: 'refused', reason: 'notFound' });
    expect(
      applyOperation(TEXT, {
        kind: 'fixAll',
        fixes: [{ kind: 'addField', path: 'steps.nowhere', field: 'x', value: '1' }],
      }),
    ).toEqual({ kind: 'unchanged' });
    expect(
      applyOperation('steps: [', {
        kind: 'fixAll',
        fixes: [{ kind: 'addField', path: '', field: 'x', value: '1' }],
      }),
    ).toEqual({ kind: 'refused', reason: 'unreadable' });
  });
});

describe('the corrections of plan 42 — B-14', () => {
  const OPEN = `format: remote-claude/workflow@1
name: Open
trigger: { on: manual }
steps:
  work:
    action: session.start
    closeAfter: false
  each:
    action: foreach
    items: [a]
    steps:
      inside: { action: notify, message: i }
  lost: { action: notify, message: l }
`;

  it('adds the step a correction carries at the end of its list', () => {
    const top = applyOperation(OPEN, {
      kind: 'fix',
      fix: {
        kind: 'insertStep',
        path: 'steps',
        field: 'close-work',
        value: 'action: session.close\nsession: "{{ steps.work.output.sessionId }}"\n',
      },
    });
    expect(top.kind).toBe('edited');
    const steps = (
      parse(top.kind === 'edited' ? top.text : '') as { steps: Record<string, unknown> }
    ).steps;
    expect(Object.keys(steps).at(-1)).toBe('close-work');
    expect(steps['close-work']).toEqual({
      action: 'session.close',
      session: '{{ steps.work.output.sessionId }}',
    });

    const inner = applyOperation(OPEN, {
      kind: 'fix',
      fix: { kind: 'insertStep', path: 'steps.each.steps', field: 'more', value: 'action: notify' },
    });
    expect(inner.kind).toBe('edited');
    const each = (
      parse(inner.kind === 'edited' ? inner.text : '') as {
        steps: { each: { steps: Record<string, unknown> } };
      }
    ).steps.each.steps;
    expect(Object.keys(each)).toEqual(['inside', 'more']);
  });

  it('refuses a step it cannot place, and removes a step nobody reaches', () => {
    expect(
      applyOperation(OPEN, {
        kind: 'fix',
        fix: { kind: 'insertStep', path: 'steps.nowhere', field: 'x', value: 'action: notify' },
      }).kind,
    ).toBe('refused');
    expect(
      applyOperation(OPEN, {
        kind: 'fix',
        fix: { kind: 'insertStep', path: 'steps', field: 'x', value: null },
      }).kind,
    ).toBe('refused');
    const removed = applyOperation(OPEN, {
      kind: 'fix',
      fix: { kind: 'removeStep', path: 'steps', field: 'lost', value: null },
    });
    expect(removed.kind).toBe('edited');
    expect(removed.kind === 'edited' ? removed.text : '').not.toContain('lost:');
  });
});
