import { describe, expect, it } from 'vitest';

import { LogCursor, LogCursorInvalidError } from '@domain/diagnostics';

describe('the cursor of the log — plan 18, B-08', () => {
  it('names a line of a run, and reads back what it wrote', () => {
    const cursor = LogCursor.of('mh2x1k', 4120);

    expect(cursor.toString()).toBe('mh2x1k.4120');
    expect(LogCursor.parse('mh2x1k.4120')).toEqual(cursor);
  });

  it('decodes a cursor of another run, and tells it apart — never an error — S-15', () => {
    const earlier = LogCursor.parse('e7.4120');

    expect(earlier.isOf('e7')).toBe(true);
    expect(earlier.isOf('mh2x1k')).toBe(false);
  });

  it.each([
    'e7',
    '.4120',
    'e7.',
    'e7.0',
    'e7.-1',
    'e7.01',
    'E7.12',
    'e7.12.3',
    'e7.1e3',
    'e7.9999999999999999',
    'a-very-long-epoch-name.1',
    ' e7.1',
  ])('refuses %j — malformed or forged — S-16', (text) => {
    expect(() => LogCursor.parse(text)).toThrow(LogCursorInvalidError);
  });
});
