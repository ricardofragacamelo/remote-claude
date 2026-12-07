import { describe, expect, it } from 'vitest';

import { contentHashOf, isRunActive, lineDiff } from '@domain/workflow';

describe('what the versions and runs are kept with — plan 32, B-12, B-13', () => {
  it('hashes a text the same twice, and two texts apart', () => {
    expect(contentHashOf('a')).toBe(contentHashOf('a'));
    expect(contentHashOf('a')).not.toBe(contentHashOf('b'));
    expect(contentHashOf('a')).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('says the lines only one text has, and keeps the common ones — D-03', () => {
    expect(lineDiff('a\nb\nc', 'a\nx\nc\nd')).toBe('  a\n+ x\n- b\n  c\n+ d');
    expect(lineDiff('same', 'same')).toBe('  same');
    expect(lineDiff('gone', '')).toBe('+ \n- gone');
  });

  it('says a text too big to compare whole, one side after the other', () => {
    const big = Array.from({ length: 2_100 }, (_, index) => `line ${String(index)}`).join('\n');
    const diff = lineDiff(big, `${big}\nmore`).split('\n');

    expect(diff[0]).toBe('- line 0');
    expect(diff.at(-1)).toBe('+ more');
  });

  it('knows which runs are still in the engine’s hands', () => {
    expect(isRunActive('waiting')).toBe(true);
    expect(isRunActive('interrupted')).toBe(true);
    expect(isRunActive('succeeded')).toBe(false);
    expect(isRunActive('stopped')).toBe(false);
  });
});
