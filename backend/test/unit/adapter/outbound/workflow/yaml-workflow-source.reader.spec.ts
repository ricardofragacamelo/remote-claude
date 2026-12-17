import { describe, expect, it } from 'vitest';

import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';

const reader = new YamlWorkflowSourceReader();

describe('reading the YAML of a workflow — plan 32, B-05', () => {
  it('gives the structure, and the line and column of each key', () => {
    const reading = reader.read(
      'format: x\nsteps:\n  review:\n    action: notify\n  list:\n    - one\n    - two\n',
    );

    expect(reading.kind).toBe('read');
    if (reading.kind !== 'read') {
      return;
    }
    expect(reading.value).toEqual({
      format: 'x',
      steps: { review: { action: 'notify' }, list: ['one', 'two'] },
    });
    expect(reading.locate([])).toEqual({ line: 1, column: 1 });
    expect(reading.locate(['steps', 'review', 'action'])).toEqual({ line: 4, column: 5 });
    expect(reading.locate(['steps', 'list', 1])).toEqual({ line: 7, column: 7 });
    expect(reading.locate(['steps', 'review', 'missing'])).toEqual({ line: 3, column: 3 });
    expect(reading.locate(['steps', 'list', 9])).toEqual({ line: 5, column: 3 });
    expect(reading.locate(['format', 'deeper'])).toEqual({ line: 1, column: 1 });
  });

  it('refuses a text that is not YAML with the place of the error, and no structure — S-12', () => {
    const tabs = reader.read('steps:\n\tbad: 1\n');
    const twice = reader.read('name: a\nname: b\n');

    expect(tabs).toMatchObject({ kind: 'unreadable', reason: 'syntax' });
    expect(twice).toEqual({
      kind: 'unreadable',
      reason: 'syntax',
      position: { line: 2, column: 1 },
    });
  });

  it('refuses an alias bomb past the ceiling — D-30', () => {
    const bomb = ['a: &a [x, x, x, x, x, x, x, x, x, x]'];
    for (let level = 1; level < 6; level += 1) {
      bomb.push(
        `${'b'.repeat(level)}: &${'b'.repeat(level)} [${Array.from({ length: 10 }, () => (level === 1 ? '*a' : `*${'b'.repeat(level - 1)}`)).join(', ')}]`,
      );
    }

    expect(new YamlWorkflowSourceReader(100).read(bomb.join('\n'))).toEqual({
      kind: 'unreadable',
      reason: 'aliases',
      position: null,
    });
    expect(reader.read('a: &a 1\nb: *a\n').kind).toBe('read');
  });

  it('reads the alias ceiling in force on every reading — ADR-033, S-66', () => {
    let ceiling = 1_000;
    const live = new YamlWorkflowSourceReader(() => ceiling);
    const text = 'a: &a [1, 2]\nb: [*a, *a, *a]\n';

    expect(live.read(text).kind).toBe('read');

    ceiling = 1;

    expect(live.read(text)).toMatchObject({ kind: 'unreadable', reason: 'aliases' });
  });

  it('locates nothing in an empty text', () => {
    const reading = reader.read('');

    expect(reading.kind === 'read' && reading.locate(['x'])).toBeNull();
  });
});
