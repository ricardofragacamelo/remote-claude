import { describe, expect, it } from 'vitest';

import { readLogLine, redactLogRecord, redactText } from '@domain/diagnostics';
import { REDACTED } from '@domain/shared';

const AT = new Date('2026-11-28T10:00:00.000Z');
const JWT =
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhdXRofDQyIiwiZXhwIjoxNzAwMDAwMDAwfQ.c2lnbmF0dXJlLXZhbHVl';

function record(fields: Record<string, unknown>) {
  return readLogLine(
    JSON.stringify({
      level: 'debug',
      time: AT.toISOString(),
      service: 'backend',
      msg: '',
      ...fields,
    }),
    AT,
  );
}

describe('the redaction of the read — plan 18, B-13', () => {
  it.each([
    ['a JSON Web Token', `token was ${JWT} yesterday`, `token was ${REDACTED} yesterday`],
    [
      'a bearer credential',
      'Authorization: Bearer abc.DEF-123_~+/=',
      `Authorization: Bearer ${REDACTED}`,
    ],
    ['a basic credential', 'basic dXNlcjpwYXNz', `basic ${REDACTED}`],
    [
      'a token of a query string',
      '/callback?code=1&access_token=s3cr3t&x=2',
      `/callback?code=1&access_token=${REDACTED}&x=2`,
    ],
    ['a token of a form', 'token=abc; path=/', `token=${REDACTED}; path=/`],
    ['an api key', 'API_KEY=xyz', `API_KEY=${REDACTED}`],
    [
      'a secret inside JSON in a message',
      '{"client_secret": "shh", "name": "x"}',
      `{"client_secret": "${REDACTED}", "name": "x"}`,
    ],
    ['text with nothing secret', 'the token count is 42', 'the token count is 42'],
  ])('replaces %s by its shape — S-31', (_case, text, expected) => {
    expect(redactText(text)).toBe(expected);
  });

  it('redacts the message, the operation and every string of the fields, and counts the marks', () => {
    const served = redactLogRecord(
      record({
        msg: `sent Bearer ${JWT}`,
        op: `http.request?token=abc`,
        module: 'auth',
        url: `/x?access_token=${JWT}`,
        nested: { list: [`id_token=${JWT}`, 3, null], deep: { text: 'fine' } },
      }),
    );

    expect(JSON.stringify(served.record)).not.toContain('eyJ');
    expect(JSON.stringify(served.record)).not.toContain('abc');
    expect(served.record.msg).toBe(`sent Bearer ${REDACTED}`);
    expect(served.record.op).toBe(`http.request?token=${REDACTED}`);
    expect(served.record.fields['nested']).toEqual({
      list: [`id_token=${REDACTED}`, 3, null],
      deep: { text: 'fine' },
    });
    expect(served.redacted).toBe(4);
  });

  it('replaces whole every field named like a secret, whatever its value — S-33', () => {
    const served = redactLogRecord(
      record({
        password: 'hunter2',
        headers: { Authorization: 'whatever', cookie: ['a', 'b'] },
        apiKey: { value: 'k' },
        refreshTokenCount: 3,
      }),
    );

    expect(served.record.fields).toEqual({
      password: REDACTED,
      headers: { Authorization: REDACTED, cookie: REDACTED },
      apiKey: REDACTED,
      refreshTokenCount: REDACTED,
    });
    expect(served.redacted).toBe(5);
  });

  it('counts the marks the logger already left, by name — the line says how many it carries', () => {
    const served = redactLogRecord(
      record({ msg: `kept ${REDACTED}`, payload: { note: REDACTED } }),
    );

    expect(served.redacted).toBe(2);
  });

  it('redacts whole what is nested deeper than it walks', () => {
    let deep: unknown = 'bottom';
    for (let level = 0; level < 12; level += 1) {
      deep = { level: deep };
    }

    const served = JSON.stringify(
      redactLogRecord(record({ deep, arrays: [[[[[[[[['x']]]]]]]]] })).record,
    );

    expect(served).not.toContain('bottom');
    expect(served).toContain(REDACTED);
  });

  it('leaves a line with nothing secret as it was, and says so', () => {
    const plain = record({ msg: 'session started', module: 'session', count: 3 });
    const served = redactLogRecord(plain);

    expect(served.record).toEqual(plain);
    expect(served.redacted).toBe(0);
  });

  it('does not backtrack on a crafted line', () => {
    const crafted = `"${'a'.repeat(50_000)}token${'"'.repeat(10_000)}:`;
    const started = performance.now();

    redactText(crafted);

    expect(performance.now() - started).toBeLessThan(1_000);
  });
});
