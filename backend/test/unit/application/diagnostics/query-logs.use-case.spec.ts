import { describe, expect, it } from 'vitest';

import { QueryLogsUseCase, TRACE_MAX_ENTRIES } from '@application/diagnostics';
import { LogCursorInvalidError, OperatorRequiredError } from '@domain/diagnostics';
import { REDACTED } from '@domain/shared';
import { LogBuffer, OPERATOR, SOMEBODY } from '../../../support/fakes/log-buffer';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhdXRofDQyIn0.c2lnbmF0dXJl';

function setup(settings: ConstructorParameters<typeof LogBuffer>[0] = {}) {
  const buffer = new LogBuffer(settings);
  return { buffer, query: new QueryLogsUseCase(buffer.reading) };
}

const msgs = (page: { entries: readonly { msg: string }[] }) =>
  page.entries.map((entry) => entry.msg);

describe('the page of the log — plan 18, B-13', () => {
  it('answers the newest lines, oldest first, with where the buffer ends', () => {
    const { buffer, query } = setup();
    const last = buffer.writeMany(5);

    const page = query.page(OPERATOR, { filter: {}, limit: 3 });

    expect(msgs(page)).toEqual(['line 3', 'line 4', 'line 5']);
    expect(page.lastCursor).toBe(buffer.cursor(last));
    expect(page.nextCursor).toBeNull();
    expect(page.prevCursor).toBe(buffer.cursor(3));
    expect(page).not.toHaveProperty('gap');
    expect(page).not.toHaveProperty('reset');
  });

  it('walks back with `before` and forward with `after`, to both ends', () => {
    const { buffer, query } = setup();
    buffer.writeMany(5);

    const older = query.page(OPERATOR, { filter: {}, before: buffer.cursor(3), limit: 5 });
    const newer = query.page(OPERATOR, { filter: {}, after: buffer.cursor(2), limit: 2 });
    const end = query.page(OPERATOR, { filter: {}, after: buffer.cursor(3), limit: 5 });
    const nothing = query.page(OPERATOR, { filter: {}, after: buffer.cursor(5), limit: 5 });
    const nothingBefore = query.page(OPERATOR, { filter: {}, before: buffer.cursor(1), limit: 5 });

    expect(msgs(older)).toEqual(['line 1', 'line 2']);
    expect(older.prevCursor).toBeNull();
    expect(older.nextCursor).toBe(buffer.cursor(2));
    expect(msgs(newer)).toEqual(['line 3', 'line 4']);
    expect(newer.nextCursor).toBe(buffer.cursor(4));
    expect(newer.prevCursor).toBe(buffer.cursor(3));
    expect(msgs(end)).toEqual(['line 4', 'line 5']);
    expect(end.nextCursor).toBeNull();
    expect(nothing.entries).toEqual([]);
    expect(nothing.prevCursor).toBeNull();
    expect(nothingBefore.nextCursor).toBeNull();
  });

  it('filters by the structure of the line and by literal terms, on the served line', () => {
    const { buffer, query } = setup();
    buffer.write({ level: 'debug', module: 'session', msg: 'turn timeout' });
    buffer.write({ level: 'error', module: 'session', msg: 'engine timeout', userId: 'auth|42' });
    buffer.write({ level: 'error', module: 'files', msg: 'disk timeout' });
    buffer.write({ level: 'error', module: 'session', msg: 'retried timeout' });

    const page = query.page(OPERATOR, {
      filter: { level: 'warn', module: 'session', q: 'TIMEOUT !retried' },
      limit: 10,
    });

    expect(msgs(page)).toEqual(['engine timeout']);
    expect(page.entries[0]?.userId).toBe('auth|42');
  });

  it('serves every user’s lines to the operator, and filters by user — S-38', () => {
    const { buffer, query } = setup();
    buffer.write({ userId: 'auth|1', msg: 'of one' });
    buffer.write({ userId: 'auth|2', msg: 'of another' });

    expect(msgs(query.page(OPERATOR, { filter: {}, limit: 10 }))).toEqual(['of one', 'of another']);
    expect(msgs(query.page(OPERATOR, { filter: { userId: 'auth|2' }, limit: 10 }))).toEqual([
      'of another',
    ]);
  });

  it('never finds by search the text the redaction removed', () => {
    const { buffer, query } = setup();
    buffer.write({ msg: `Bearer ${JWT}` });

    expect(query.page(OPERATOR, { filter: { q: 'eyJhbGci' }, limit: 10 }).entries).toEqual([]);
    expect(query.page(OPERATOR, { filter: { q: 'redacted' }, limit: 10 }).entries).toHaveLength(1);
  });

  it('serves every line redacted, with how many marks it carries — S-31, S-33', () => {
    const { buffer, query } = setup();
    buffer.write({ msg: `token=${JWT}`, password: 'hunter2', url: `/x?access_token=${JWT}` });

    const [entry] = query.page(OPERATOR, { filter: {}, limit: 1 }).entries;

    expect(JSON.stringify(entry)).not.toContain(JWT);
    expect(JSON.stringify(entry)).not.toContain('hunter2');
    expect(entry?.fields['password']).toBe(REDACTED);
    expect(entry?.redacted).toBe(3);
  });

  it('starts from the oldest with `reset`, for a cursor of an earlier run — S-15', () => {
    const { buffer, query } = setup();
    buffer.writeMany(3);

    const page = query.page(OPERATOR, { filter: {}, after: 'e7.4120', limit: 2 });

    expect(page.reset).toBe(true);
    expect(msgs(page)).toEqual(['line 1', 'line 2']);
    expect(page.prevCursor).toBeNull();
    expect(page.nextCursor).toBe(buffer.cursor(2));
  });

  it.each(['nonsense', 'e7.0', 'x'.repeat(65)])('refuses the cursor %j — S-16', (cursor) => {
    const { buffer, query } = setup();
    buffer.writeMany(2);

    expect(() => query.page(OPERATOR, { filter: {}, after: cursor, limit: 2 })).toThrow(
      LogCursorInvalidError,
    );
  });

  it('refuses a cursor of this run that names a line never written — forged — S-16', () => {
    const { buffer, query } = setup();
    buffer.writeMany(2);

    expect(() => query.page(OPERATOR, { filter: {}, before: buffer.cursor(3), limit: 2 })).toThrow(
      LogCursorInvalidError,
    );
  });

  it('says how many lines after the cursor left the buffer before they were read — gap', () => {
    const { buffer, query } = setup({ maxBytes: 600, reserveBytes: 0 });
    buffer.writeMany(20);

    const page = query.page(OPERATOR, { filter: {}, after: buffer.cursor(1), limit: 50 });
    const held = buffer.store.stats().lines;

    expect(page.gap).toBe(19 - held);
    expect(page.entries).toHaveLength(held);
  });

  it('answers an empty page with `disabled` when the buffer is off — S-20', () => {
    const { buffer, query } = setup({ maxBytes: 0 });
    buffer.writeMany(3);

    expect(query.page(OPERATOR, { filter: {}, limit: 10 })).toEqual({
      entries: [],
      nextCursor: null,
      prevCursor: null,
      lastCursor: null,
      disabled: true,
    });
  });

  it('serves no line to whoever is not an operator — S-08, S-35', () => {
    const { buffer, query } = setup();
    buffer.writeMany(3);

    expect(() => query.page(SOMEBODY, { filter: {}, limit: 10 })).toThrow(OperatorRequiredError);
    expect(() => query.facets(SOMEBODY, {})).toThrow(OperatorRequiredError);
    expect(() => query.trace(SOMEBODY, 't-1')).toThrow(OperatorRequiredError);
  });
});

describe('the facets of the log', () => {
  it('counts modules, operations and levels of the matching lines, most frequent first', () => {
    const { buffer, query } = setup();
    buffer.write({ level: 'debug', module: 'session', op: 'engine.output' });
    buffer.write({ level: 'debug', module: 'session', op: 'engine.input' });
    buffer.write({ level: 'warn', module: 'files', op: 'engine.output' });
    buffer.write({ level: 'error', module: 'files' });
    buffer.write({ level: 'info', module: 'auth', op: `x?token=${JWT}` });

    const facets = query.facets(OPERATOR, { level: 'debug' });

    expect(facets.modules).toEqual([
      { value: 'files', count: 2 },
      { value: 'session', count: 2 },
      { value: 'auth', count: 1 },
    ]);
    expect(facets.ops).toEqual([
      { value: 'engine.output', count: 2 },
      { value: 'engine.input', count: 1 },
      { value: `x?token=${REDACTED}`, count: 1 },
    ]);
    expect(facets.levels).toEqual([
      { value: 'trace', count: 0 },
      { value: 'debug', count: 2 },
      { value: 'info', count: 1 },
      { value: 'warn', count: 1 },
      { value: 'error', count: 1 },
      { value: 'fatal', count: 0 },
    ]);
  });

  it('applies the terms of the search to the facets too', () => {
    const { buffer, query } = setup();
    buffer.write({ module: 'session', msg: 'needle' });
    buffer.write({ module: 'files', msg: 'hay' });

    expect(query.facets(OPERATOR, { q: 'needle' }).modules).toEqual([
      { value: 'session', count: 1 },
    ]);
  });
});

describe('the trace of a traceId — S-39, S-40', () => {
  it('chains the lines of the trace in order, pairing each edge and marking what hangs', () => {
    const { buffer, query } = setup();
    buffer.write({ traceId: 't-1', op: 'http.request' });
    buffer.write({ traceId: 't-2', op: 'http.request' });
    buffer.write({ traceId: 't-1', op: 'engine.input' });
    buffer.write({ traceId: 't-1', op: 'http.response', durationMs: 40 });

    const trace = query.trace(OPERATOR, 't-1');

    expect(trace.traceId).toBe('t-1');
    expect(trace.entries.map((entry) => entry.op)).toEqual([
      'http.request',
      'engine.input',
      'http.response',
    ]);
    expect(trace.pairs).toEqual([
      {
        op: 'http.request',
        startCursor: buffer.cursor(1),
        endCursor: buffer.cursor(4),
        durationMs: 40,
        pending: false,
      },
      { op: 'engine.input', startCursor: buffer.cursor(3), endCursor: null, pending: true },
    ]);
  });

  it('answers an empty chain for a trace nobody knows — never an error', () => {
    const { buffer, query } = setup();
    buffer.writeMany(2);

    expect(query.trace(OPERATOR, 'unknown')).toEqual({
      traceId: 'unknown',
      entries: [],
      pairs: [],
    });
  });

  it('brings at most the contract’s ceiling of lines', () => {
    const { buffer, query } = setup({ maxBytes: 16 * 1024 * 1024 });
    buffer.writeMany(TRACE_MAX_ENTRIES + 5, { traceId: 't-big' });

    expect(query.trace(OPERATOR, 't-big').entries).toHaveLength(TRACE_MAX_ENTRIES);
  });
});
