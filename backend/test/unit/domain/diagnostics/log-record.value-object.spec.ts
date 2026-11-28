import { describe, expect, it } from 'vitest';

import {
  headOf,
  isFollowEcho,
  isLogLevel,
  isReserved,
  levelRank,
  LOG_LEVELS,
  readLogLine,
} from '@domain/diagnostics';

const RECEIVED = new Date('2026-11-28T10:00:00.000Z');

/** A line as the root logger writes it (docs/architecture/shared/03-logging.md). */
function pinoLine(fields: Record<string, unknown>): string {
  return `${JSON.stringify({
    level: 'info',
    time: '2026-11-28T09:59:59.123Z',
    service: 'backend',
    msg: 'http response',
    ...fields,
  })}\n`;
}

describe('a line of the backend’s log, read — plan 18, B-08', () => {
  it('normalises the shared fields and keeps every other one in `fields` — S-12', () => {
    const record = readLogLine(
      pinoLine({
        level: 'debug',
        module: 'session',
        op: 'http.response',
        traceId: 't-1',
        sessionId: 's-1',
        userId: 'auth|42',
        durationMs: 12.6,
        httpStatus: 200,
        url: '/sessions',
      }),
      RECEIVED,
    );

    expect(record).toEqual({
      level: 'debug',
      time: '2026-11-28T09:59:59.123Z',
      timeMs: Date.parse('2026-11-28T09:59:59.123Z'),
      service: 'backend',
      msg: 'http response',
      module: 'session',
      op: 'http.response',
      traceId: 't-1',
      sessionId: 's-1',
      userId: 'auth|42',
      durationMs: 13,
      fields: { httpStatus: 200, url: '/sessions' },
      truncated: false,
      unparsed: false,
    });
  });

  it('leaves out the optional fields a line does not have, never as `undefined`', () => {
    const record = readLogLine(pinoLine({}), RECEIVED);

    expect(Object.keys(record)).not.toContain('module');
    expect(Object.keys(record)).not.toContain('durationMs');
    expect(Object.keys(headOf(record))).toEqual(['level', 'time', 'timeMs']);
  });

  it.each([
    ['garbage written into the destination', 'not json at all\n'],
    ['JSON that is not an object', '[1, 2, 3]'],
    ['an empty line', ''],
  ])('keeps %s as text marked `unparsed`, never throwing — S-13', (_case, text) => {
    const record = readLogLine(text, RECEIVED);

    expect(record.unparsed).toBe(true);
    expect(record.msg).toBe(text.trimEnd());
    expect(record.fields).toEqual({});
    expect(record.time).toBe(RECEIVED.toISOString());
    expect(record.level).toBe('info');
    expect(record.service).toBe('backend');
  });

  it.each([
    [30, 'info'],
    [50, 'error'],
    [60, 'fatal'],
    [35, 'info'],
    ['verbose', 'info'],
    [undefined, 'info'],
  ])('reads the level %s as %s', (level, expected) => {
    expect(readLogLine(pinoLine({ level }), RECEIVED).level).toBe(expected);
  });

  it.each([
    [
      'a number of milliseconds',
      Date.parse('2026-01-01T00:00:00.000Z'),
      '2026-01-01T00:00:00.000Z',
    ],
    ['no time at all', undefined, RECEIVED.toISOString()],
    ['a time that is not one', 'yesterday', RECEIVED.toISOString()],
    ['a time of another type', true, RECEIVED.toISOString()],
  ])('reads %s as the time of the line', (_case, time, expected) => {
    expect(readLogLine(pinoLine({ time }), RECEIVED).time).toBe(expected);
  });

  it('takes only text for the text fields, and a finite number for the duration', () => {
    const record = readLogLine(
      pinoLine({ module: 7, op: null, msg: 42, service: false, durationMs: 'slow' }),
      RECEIVED,
    );

    expect(record.module).toBeUndefined();
    expect(record.op).toBeUndefined();
    expect(record.msg).toBe('');
    expect(record.service).toBe('backend');
    expect(record.durationMs).toBeUndefined();
  });

  it('tells the live follow’s own echo from any other line — R-02', () => {
    const echo = (fields: Record<string, unknown>) =>
      isFollowEcho(readLogLine(pinoLine(fields), RECEIVED));

    expect(echo({ op: 'diag.logs.follow' })).toBe(true);
    expect(echo({ op: 'ws.outbound', type: 'diag.logs.appended' })).toBe(true);
    expect(echo({ op: 'ws.outbound', type: 'diag.logs.reset' })).toBe(true);
    expect(echo({ op: 'ws.outbound', type: 'session.started' })).toBe(false);
    expect(echo({ op: 'ws.outbound' })).toBe(false);
    expect(echo({ op: 'http.request', type: 'diag.logs.appended' })).toBe(false);
  });
});

describe('the levels of the log', () => {
  it('orders the six levels, lowest first, and knows only them', () => {
    expect(LOG_LEVELS.map(levelRank)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(isLogLevel('warn')).toBe(true);
    expect(isLogLevel('verbose')).toBe(false);
    expect(isLogLevel(40)).toBe(false);
  });

  it('keeps `warn`, `error` and `fatal` in the reserve, and nothing below — D-10', () => {
    expect(LOG_LEVELS.filter(isReserved)).toEqual(['warn', 'error', 'fatal']);
  });
});
