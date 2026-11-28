import { describe, expect, it } from 'vitest';

import {
  chipsOf,
  facetFilter,
  filterQuery,
  fromLocalInput,
  hasFilters,
  toLocalInput,
  toLogFilter,
  withFilter,
  withPeriod,
  withTerm,
} from '@/features/diagnostics/lib/log-filter';

describe('the filter of the logs, from the address — plan 18, B-16, B-18', () => {
  it('is the search, with the period as instants the backend takes', () => {
    expect(
      toLogFilter({
        level: 'warn',
        levels: ['warn', 'error'],
        q: 'boom !health',
        from: '2026-11-28',
        to: '2026-11-28T10:00:00Z',
        module: undefined,
      }),
    ).toEqual({
      level: 'warn',
      levels: ['warn', 'error'],
      q: 'boom !health',
      from: '2026-11-28T00:00:00.000Z',
      to: '2026-11-28T10:00:00.000Z',
    });
  });

  it('writes a query string, a list as one value, nothing for what is absent', () => {
    expect(
      filterQuery({ levels: ['warn', 'error'], q: 'a b' }, { limit: 500, after: undefined }),
    ).toBe('?levels=warn%2Cerror&q=a+b&limit=500');
    expect(filterQuery({})).toBe('');
  });

  it('changes one filter, and takes it out when emptied', () => {
    expect(withFilter({ module: 'session' }, 'op', 'http.request')).toEqual({
      module: 'session',
      op: 'http.request',
    });
    expect(withFilter({ module: 'session' }, 'module', '')).toEqual({ module: undefined });
  });

  it('measures a shortcut back from now, and "since the restart" is no period', () => {
    const now = new Date('2026-11-28T12:00:00.000Z');

    expect(withPeriod({ to: 'x' }, 'last15m', now)).toEqual({
      from: '2026-11-28T11:45:00.000Z',
      to: undefined,
    });
    expect(withPeriod({}, 'lastHour', now).from).toBe('2026-11-28T11:00:00.000Z');
    expect(withPeriod({ from: 'x' }, 'sinceRestart', now)).toEqual({
      from: undefined,
      to: undefined,
    });
  });

  it('knows whether anything narrows the view, and the ids as chips', () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ q: 'x' })).toBe(true);
    expect(chipsOf({ traceId: 't1', userId: 'u1', q: 'x' })).toEqual([
      { key: 'traceId', value: 't1' },
      { key: 'userId', value: 'u1' },
    ]);
  });

  it('adds a term once', () => {
    expect(withTerm(undefined, '!health')).toBe('!health');
    expect(withTerm('boom  ', '!health')).toBe('boom !health');
    expect(withTerm('boom !health', '!health')).toBe('boom !health');
  });

  it('reads and writes the fields of the period in this browser’s clock', () => {
    expect(fromLocalInput('')).toBeUndefined();
    expect(fromLocalInput('not a time')).toBeUndefined();
    expect(fromLocalInput(toLocalInput('2026-11-28T10:30:00.000Z'))).toBe(
      '2026-11-28T10:30:00.000Z',
    );
    expect(toLocalInput(undefined)).toBe('');
  });

  it('asks the counts without the module and the operation', () => {
    expect(facetFilter({ module: 'a', op: 'b', level: 'warn' })).toEqual({ level: 'warn' });
  });
});
