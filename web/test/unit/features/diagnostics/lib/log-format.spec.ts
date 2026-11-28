import { describe, expect, it } from 'vitest';

import {
  childPath,
  childrenOf,
  clockTime,
  copyText,
  formatTime,
  isBranch,
  isRedacted,
  lineJson,
  lineObject,
  shortTrace,
} from '@/features/diagnostics/lib/log-format';
import { anEntry } from '../../../../support/logs';

describe('how a line reads — plan 18, B-17', () => {
  it('shortens a trace, and leaves a short one alone', () => {
    expect(shortTrace('0123456789abcdef')).toBe('01234567');
    expect(shortTrace('abc')).toBe('abc');
  });

  it('recognises the mark of the redaction, and nothing else', () => {
    expect(isRedacted('[REDACTED]')).toBe(true);
    expect(isRedacted('REDACTED')).toBe(false);
  });

  it('writes the time in UTC, in this clock, or as how long ago', () => {
    const now = new Date('2026-11-28T12:00:05.000Z');

    expect(formatTime('2026-11-28T12:00:00.123Z', 'utc', 'en', now)).toBe('12:00:00.123');
    expect(formatTime('2026-11-28T12:00:00.123Z', 'local', 'en', now)).toMatch(
      /\d{2}:\d{2}:\d{2}\.123/,
    );
    expect(formatTime('2026-11-28T12:00:00.000Z', 'relative', 'en', now)).toBe('5 sec. ago');
    expect(formatTime('nonsense', 'utc', 'en', now)).toBe('nonsense');
    expect(clockTime('2026-11-28T12:00:00.000Z', 'en')).toMatch(/\d{1,2}:\d{2}/);
  });

  it('is the backend’s line, without what the product added', () => {
    const entry = anEntry(1, { fields: { payload: { token: '[REDACTED]' } }, redacted: 1 });

    expect(lineObject(entry)).not.toHaveProperty('cursor');
    expect(lineObject(entry)).not.toHaveProperty('redacted');
    expect(lineObject(entry)).toMatchObject({ msg: 'line 1', payload: { token: '[REDACTED]' } });
    expect(JSON.parse(lineJson(entry))).toEqual(lineObject(entry));
  });

  it('writes the path of a value as code would reach it', () => {
    expect(childPath('', 'payload')).toBe('payload');
    expect(childPath('', 'a-b')).toBe('["a-b"]');
    expect(childPath('payload', 'items')).toBe('payload.items');
    expect(childPath('payload.items', 0)).toBe('payload.items[0]');
    expect(childPath('payload', 'x y')).toBe('payload["x y"]');
  });

  it('copies text as it is and anything else as JSON', () => {
    expect(copyText('a')).toBe('a');
    expect(copyText({ a: 1 })).toBe('{"a":1}');
  });

  it('opens objects and lists, never a value', () => {
    expect(isBranch({})).toBe(true);
    expect(isBranch([])).toBe(true);
    expect(isBranch(null)).toBe(false);
    expect(childrenOf(['x'])).toEqual([[0, 'x']]);
    expect(childrenOf({ a: 1 })).toEqual([['a', 1]]);
  });
});
