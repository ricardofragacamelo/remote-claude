import { describe, expect, it } from 'vitest';

import { parseShellMark, unescapeValue } from '@/features/terminal/lib/shell-integration';

describe('the marks of the shell integration — plan 12, D-12', () => {
  it.each([
    ['A', { kind: 'promptStart' }],
    ['B', { kind: 'commandStart' }],
    ['C', { kind: 'executed' }],
    ['D;0', { kind: 'finished', exitCode: 0 }],
    ['D;127', { kind: 'finished', exitCode: 127 }],
    ['D', { kind: 'finished', exitCode: null }],
    ['D;x', { kind: 'finished', exitCode: null }],
    ['E;ls\\x3b-la', { kind: 'commandLine', commandLine: 'ls;-la' }],
    ['E;echo \\\\n', { kind: 'commandLine', commandLine: 'echo \\n' }],
    ['P;Cwd=/srv/app\\x3bx', { kind: 'cwd', cwd: '/srv/app;x' }],
  ])('reads %s', (data, mark) => {
    expect(parseShellMark(data)).toEqual(mark);
  });

  it('ignores what it does not know rather than drawing it', () => {
    expect(parseShellMark('P;Other=1')).toBeNull();
    expect(parseShellMark('Z')).toBeNull();
    expect(parseShellMark('toString')).toBeNull();
    expect(parseShellMark('')).toBeNull();
  });

  it('unescapes the backslash and the hex escapes', () => {
    expect(unescapeValue('a\\\\b\\x0ac')).toBe('a\\b\nc');
  });
});
