import { describe, expect, it } from 'vitest';

import { CONTEXT_LINES, terminalContext } from '@/features/terminal/lib/context-text';

describe('what the terminal hands the agent — plan 12, S-148', () => {
  it('is the selection when there is one', () => {
    expect(terminalContext('npm ERR! x', ['a', 'b'])).toEqual({
      content: 'npm ERR! x',
      truncated: false,
      source: 'selection',
    });
  });

  it('is the last lines that are not blank when nothing is selected', () => {
    const lines = [...Array.from({ length: 80 }, (_, index) => `line ${String(index)}`), '', ' '];
    const context = terminalContext('  ', lines);

    expect(context?.source).toBe('lastLines');
    expect(context?.content.split('\n')).toHaveLength(CONTEXT_LINES);
    expect(context?.content.endsWith('line 79')).toBe(true);
  });

  it('never passes the ceiling, keeping the end', () => {
    const context = terminalContext('x'.repeat(30) + 'END', [], 10);

    expect(context).toEqual({ content: 'xxxxxxxEND', truncated: true, source: 'selection' });
  });

  it('gives nothing when there is nothing', () => {
    expect(terminalContext('', ['', '  '])).toBeNull();
    expect(terminalContext('', [])).toBeNull();
  });
});
