import { describe, expect, it } from 'vitest';
import { Wallet } from 'lucide-react';

import {
  DEFAULT_USAGE_SEARCH,
  hasFilters,
  readUsageSearch,
  withoutFilters,
} from '@/features/usage/lib/usage-search';
import { usageTabs } from '@/features/usage/lib/usage-tabs';

describe('the search of the usage screen — plan 16, B-05, S-06', () => {
  it('reads every field of a full link', () => {
    expect(
      readUsageSearch({
        tab: 'sessions',
        preset: 'custom',
        from: '2026-09-01',
        to: '2026-09-10',
        model: ['a', 'b', 'a'],
        folder: '  /srv/x ',
        granularity: 'week',
        metric: 'tokens',
        q: 'fix',
        sort: 'turns',
        order: 'asc',
        table: true,
      }),
    ).toEqual({
      tab: 'sessions',
      preset: 'custom',
      from: '2026-09-01',
      to: '2026-09-10',
      model: ['a', 'b'],
      folder: '/srv/x',
      granularity: 'week',
      metric: 'tokens',
      q: 'fix',
      sort: 'turns',
      order: 'asc',
      table: true,
    });
  });

  it('falls back field by field, never an error — S-06', () => {
    expect(
      readUsageSearch({
        tab: 'nope',
        preset: 'forever',
        from: '2026-09-01',
        model: [null, ' '],
        granularity: 'hour',
        metric: 'joules',
        sort: 'size',
        order: 'up',
        table: 'yes',
      }),
    ).toEqual({
      ...DEFAULT_USAGE_SEARCH,
      from: undefined,
      to: undefined,
      model: undefined,
      folder: undefined,
      granularity: undefined,
      q: undefined,
      table: undefined,
    });
  });

  it('keeps one model given alone, and the ends of a period only for a custom one', () => {
    expect(readUsageSearch({ model: 'm' }).model).toEqual(['m']);
    expect(readUsageSearch({ preset: '7d', from: '2026-09-01', to: '2026-09-02' })).toMatchObject({
      from: undefined,
      to: undefined,
    });
    expect(readUsageSearch({ preset: 'custom', from: '2026-02-30' }).from).toBeUndefined();
  });

  it('caps the models of a link at the backend’s ceiling', () => {
    const many = Array.from({ length: 40 }, (_, index) => `m${String(index)}`);
    expect(readUsageSearch({ model: many }).model).toHaveLength(32);
  });

  it('accepts a tab a later phase registers, through the same path — B-05', () => {
    const undo = usageTabs.register({
      id: 'budgets',
      position: 600,
      labelKey: 'usage.tab.models',
      icon: Wallet,
    });
    try {
      expect(readUsageSearch({ tab: 'budgets' }).tab).toBe('budgets');
    } finally {
      undo();
    }
    expect(readUsageSearch({ tab: 'budgets' }).tab).toBe('overview');
  });

  it('tells a search with filters, and takes them all away keeping the rest', () => {
    expect(hasFilters(DEFAULT_USAGE_SEARCH)).toBe(false);
    expect(hasFilters({ ...DEFAULT_USAGE_SEARCH, preset: 'today' })).toBe(true);
    expect(hasFilters({ ...DEFAULT_USAGE_SEARCH, model: ['m'] })).toBe(true);
    expect(hasFilters({ ...DEFAULT_USAGE_SEARCH, folder: '/x' })).toBe(true);
    expect(hasFilters({ ...DEFAULT_USAGE_SEARCH, granularity: 'day' })).toBe(true);
    expect(hasFilters({ ...DEFAULT_USAGE_SEARCH, q: 'x', sort: 'name' })).toBe(false);

    const filtered = {
      ...DEFAULT_USAGE_SEARCH,
      tab: 'models',
      preset: 'custom' as const,
      from: 'a',
      to: 'b',
      model: ['m'],
      folder: '/x',
      granularity: 'day' as const,
      sort: 'name' as const,
    };
    expect(withoutFilters(filtered)).toEqual({
      ...DEFAULT_USAGE_SEARCH,
      tab: 'models',
      sort: 'name',
      from: undefined,
      to: undefined,
      model: undefined,
      folder: undefined,
      granularity: undefined,
    });
  });
});
