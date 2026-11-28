import { describe, expect, it } from 'vitest';

import {
  droppedLogsSearch,
  LOG_LEVELS,
  logsSearchKey,
  readLogsSearch,
} from '@/features/diagnostics/lib/logs-search';

/** Plan 18, B-07 — the filters of the logs screen, read from the address. */
describe('the filters of the logs, read from the URL', () => {
  it('keeps every well-formed filter — S-04', () => {
    expect(
      readLogsSearch({
        level: 'warn',
        levels: ['error', 'fatal'],
        module: 'session',
        op: 'engine.',
        traceId: '9f2c1e5a-0000-4000-8000-000000000000',
        sessionId: 's1',
        userId: 'auth|42',
        q: 'timeout !ping',
        from: '2026-11-28T10:00:00Z',
        to: '2026-11-28T11:00:00.000-03:00',
      }),
    ).toEqual({
      level: 'warn',
      levels: ['error', 'fatal'],
      module: 'session',
      op: 'engine.',
      traceId: '9f2c1e5a-0000-4000-8000-000000000000',
      sessionId: 's1',
      userId: 'auth|42',
      q: 'timeout !ping',
      from: '2026-11-28T10:00:00Z',
      to: '2026-11-28T11:00:00.000-03:00',
    });
  });

  it('answers every key explicitly, so the router discards what it dropped underneath', () => {
    const read = readLogsSearch({});

    expect(Object.keys(read).sort()).toEqual(
      [
        'level',
        'levels',
        'module',
        'op',
        'traceId',
        'sessionId',
        'userId',
        'q',
        'from',
        'to',
      ].sort(),
    );
    expect(Object.values(read).every((value) => value === undefined)).toBe(true);
  });

  it('reads the levels written as a list in one parameter, without repeating one', () => {
    expect(readLogsSearch({ levels: 'warn, error,warn' }).levels).toEqual(['warn', 'error']);
  });

  it('takes a number typed by hand as its digits, and trims what it keeps', () => {
    expect(readLogsSearch({ traceId: 8, q: '  timeout  ' })).toMatchObject({
      traceId: '8',
      q: 'timeout',
    });
  });

  it('keeps a day without a time, the first of a period', () => {
    expect(readLogsSearch({ from: '2026-11-28' }).from).toBe('2026-11-28');
  });

  it('knows the six levels, lowest first', () => {
    expect(LOG_LEVELS).toEqual(['trace', 'debug', 'info', 'warn', 'error', 'fatal']);
  });
});

/** Plan 18, S-05 — what a link says wrongly is dropped, and the screen says which. */
describe('the filters a link carried and could not keep — S-05', () => {
  it.each([
    ['an unknown level', { level: 'verbose' }, ['level']],
    ['a list with an unknown level', { levels: 'warn,loud' }, ['levels']],
    ['an empty list', { levels: [] }, ['levels']],
    ['a level that is not text', { level: 3 }, ['level']],
    ['an impossible day', { from: '2026-02-30' }, ['from']],
    ['a month that does not exist', { to: '2026-13-01T00:00:00Z' }, ['to']],
    ['a date in words', { from: 'yesterday' }, ['from']],
    ['a date in another format', { from: '12/31/2026' }, ['from']],
    ['an hour that does not exist', { from: '2026-11-28T25:00:00Z' }, ['from']],
    [
      'a period that ends before it starts',
      { from: '2026-11-28', to: '2026-11-27' },
      ['from', 'to'],
    ],
    ['a search longer than the contract takes', { q: 'x'.repeat(201) }, ['q']],
    ['a module longer than the contract takes', { module: 'm'.repeat(65) }, ['module']],
    ['a filter that is an object', { traceId: { a: 1 } }, ['traceId']],
  ])('drops %s, and names it', (_case, search, dropped) => {
    expect(droppedLogsSearch(search)).toEqual(dropped);
  });

  it('keeps the rest of the link when one filter is dropped', () => {
    const search = { level: 'verbose', traceId: 't1', from: '2026-02-30' };

    expect(readLogsSearch(search)).toMatchObject({
      level: undefined,
      traceId: 't1',
      from: undefined,
    });
    expect(droppedLogsSearch(search)).toEqual(['level', 'from']);
  });

  it('warns about nothing that was never there, nor about an empty parameter', () => {
    expect(droppedLogsSearch({})).toEqual([]);
    expect(droppedLogsSearch({ q: '', level: null, other: 'x' })).toEqual([]);
    expect(droppedLogsSearch({ q: '   ' })).toEqual(['q']);
  });

  it('accepts the longest text the contract takes', () => {
    expect(droppedLogsSearch({ q: 'x'.repeat(200), userId: 'u'.repeat(256) })).toEqual([]);
  });
});

describe('the key of a view of the logs', () => {
  it('is the same for two addresses that read the same, whatever their order', () => {
    expect(logsSearchKey(readLogsSearch({ level: 'warn', traceId: 't1' }))).toBe(
      logsSearchKey(readLogsSearch({ traceId: 't1', level: 'warn', extra: 'x' })),
    );
  });

  it('differs when a filter differs', () => {
    expect(logsSearchKey(readLogsSearch({ traceId: 't1' }))).not.toBe(
      logsSearchKey(readLogsSearch({ traceId: 't2' })),
    );
  });
});
