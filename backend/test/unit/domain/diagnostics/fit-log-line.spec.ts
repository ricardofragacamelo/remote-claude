import { describe, expect, it } from 'vitest';

import { fitLogLine, readLogLine } from '@domain/diagnostics';

const AT = new Date('2026-11-28T10:00:00.000Z');
const MAX = 1_024;

function line(fields: Record<string, unknown>): string {
  return JSON.stringify({ level: 'debug', time: AT.toISOString(), service: 'backend', ...fields });
}

describe('a line over the ceiling per line — plan 18, B-09, S-19', () => {
  it('keeps a line that fits as it is', () => {
    const text = line({ msg: 'short' });

    expect(fitLogLine(text, readLogLine(text, AT), MAX)).toEqual({
      text,
      bytes: Buffer.byteLength(text),
      truncated: false,
    });
  });

  it('cuts a longer one, saying so, and keeps it a line of JSON with its head', () => {
    const text = line({
      msg: 'x'.repeat(2_000),
      module: 'session',
      op: 'engine.output',
      traceId: 't-1',
      payload: { quoted: '"'.repeat(3_000) },
    });
    const fitted = fitLogLine(text, readLogLine(text, AT), MAX);
    const read = readLogLine(fitted.text, AT);

    expect(fitted.truncated).toBe(true);
    expect(fitted.bytes).toBeLessThanOrEqual(MAX);
    expect(fitted.bytes).toBe(Buffer.byteLength(fitted.text));
    expect(read.unparsed).toBe(false);
    expect(read).toMatchObject({
      level: 'debug',
      module: 'session',
      op: 'engine.output',
      traceId: 't-1',
    });
    expect(read.msg.length).toBeLessThanOrEqual(MAX / 4);
    expect(typeof read.fields['cut']).toBe('string');
    expect(text.startsWith(read.fields['cut'] as string)).toBe(true);
  });

  it('cuts a line that is not JSON as text, never splitting a character in two', () => {
    const text = `garbage ${'é'.repeat(2_000)}`;
    const fitted = fitLogLine(text, readLogLine(text, AT), MAX);

    expect(fitted.truncated).toBe(true);
    expect(fitted.bytes).toBeLessThanOrEqual(MAX);
    expect(fitted.text.startsWith('garbage é')).toBe(true);
  });

  it('keeps cutting when even the head does not leave room for the rest', () => {
    const text = line({ msg: 'm'.repeat(500), payload: 'p'.repeat(500) });
    const fitted = fitLogLine(text, readLogLine(text, AT), 200);

    expect(fitted.truncated).toBe(true);
    expect(readLogLine(fitted.text, AT).unparsed).toBe(false);
    expect(fitted.bytes).toBeLessThanOrEqual(200);
  });
});
