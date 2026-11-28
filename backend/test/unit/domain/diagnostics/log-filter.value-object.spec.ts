import { describe, expect, it } from 'vitest';

import { hasTerms, matchesHead, matchesTerms, searchTerms } from '@domain/diagnostics';
import type { LogFilter, LogHead } from '@domain/diagnostics';

const LINE: LogHead = {
  level: 'warn',
  time: '2026-11-28T10:00:00.000Z',
  timeMs: Date.parse('2026-11-28T10:00:00.000Z'),
  module: 'session',
  op: 'engine.output',
  traceId: 't-1',
  sessionId: 's-1',
  userId: 'auth|42',
};

/** The structured part of the filter, case by case — S-14. */
describe('the filter of the log — plan 18, B-08, S-14', () => {
  it.each<[string, LogFilter, boolean]>([
    ['no filter at all', {}, true],
    ['the minimum level below the line', { level: 'info' }, true],
    ['the minimum level of the line itself', { level: 'warn' }, true],
    ['the minimum level above the line', { level: 'error' }, false],
    ['a list with the line’s level', { levels: ['debug', 'warn'] }, true],
    ['a list without it', { levels: ['debug', 'error'] }, false],
    ['a list and a minimum, both passed', { level: 'info', levels: ['warn'] }, true],
    ['a list and a minimum, one failed', { level: 'error', levels: ['warn'] }, false],
    ['the module', { module: 'session' }, true],
    ['another module', { module: 'files' }, false],
    ['the exact operation', { op: 'engine.output' }, true],
    ['a prefix ending in a dot', { op: 'engine.' }, true],
    ['a prefix of another edge', { op: 'http.' }, false],
    ['a prefix without the dot is an operation, exactly', { op: 'engine' }, false],
    ['the trace', { traceId: 't-1' }, true],
    ['another trace', { traceId: 't-2' }, false],
    ['the session', { sessionId: 's-1' }, true],
    ['another session', { sessionId: 's-2' }, false],
    ['the user', { userId: 'auth|42' }, true],
    ['another user', { userId: 'auth|7' }, false],
    ['a period from the line’s instant — included', { from: new Date(LINE.timeMs) }, true],
    ['a period from after it', { from: new Date(LINE.timeMs + 1) }, false],
    ['a period up to the line’s instant — excluded', { to: new Date(LINE.timeMs) }, false],
    ['a period up to after it', { to: new Date(LINE.timeMs + 1) }, true],
  ])('%s', (_case, filter, expected) => {
    expect(matchesHead(filter, LINE)).toBe(expected);
  });

  it('never matches an operation or a module on a line that has none', () => {
    const bare: LogHead = { level: 'info', time: LINE.time, timeMs: LINE.timeMs };

    expect(matchesHead({ op: 'engine.' }, bare)).toBe(false);
    expect(matchesHead({ module: 'session' }, bare)).toBe(false);
    expect(matchesHead({ userId: 'auth|42' }, bare)).toBe(false);
  });
});

describe('the search of the log — D-05', () => {
  it('reads literal terms, lower-cased, with `!` to exclude', () => {
    expect(searchTerms('Timeout  !retry SESSION ! ')).toEqual({
      include: ['timeout', 'session'],
      exclude: ['retry'],
    });
    expect(hasTerms(searchTerms(undefined))).toBe(false);
    expect(hasTerms(searchTerms('   '))).toBe(false);
    expect(hasTerms(searchTerms('!x'))).toBe(true);
  });

  it.each([
    ['every term present', 'timeout session', true],
    ['one term missing', 'timeout files', false],
    ['an excluded term present', 'timeout !session', false],
    ['an excluded term absent', 'timeout !files', true],
    ['the case of the text ignored', 'TIMEOUT', true],
  ])('%s', (_case, q, expected) => {
    expect(matchesTerms(searchTerms(q), 'engine timeout in session s-1')).toBe(expected);
  });

  it('is literal: `.*` finds the text `.*`, never everything — S-50', () => {
    const terms = searchTerms('.*');

    expect(matchesTerms(terms, 'a pattern like .* in the message')).toBe(true);
    expect(matchesTerms(terms, 'anything else at all')).toBe(false);
    expect(matchesTerms(searchTerms('(a+)+$'), 'aaaaaaaaaaaaaaaaaaaaaaaaaaaa!')).toBe(false);
  });
});
