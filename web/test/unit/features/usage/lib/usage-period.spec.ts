import { describe, expect, it } from 'vitest';

import {
  addDays,
  browserZone,
  daysBetween,
  isDay,
  MAX_RANGE_DAYS,
  rangeOf,
  rangeProblem,
  todayIn,
} from '@/features/usage/lib/usage-period';

describe('the days of the usage screen — plan 16, D-05', () => {
  it('knows a real day from a string that only looks like one', () => {
    expect(isDay('2026-09-24')).toBe(true);
    expect(isDay('2026-02-29')).toBe(false);
    expect(isDay('2024-02-29')).toBe(true);
    expect(isDay('2026-9-24')).toBe(false);
    expect(isDay(20260924)).toBe(false);
  });

  it('moves a day either way, across months and years', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-09-01', '2026-09-30')).toBe(29);
    expect(daysBetween('2026-09-30', '2026-09-01')).toBe(-29);
  });

  it('says what day it is in a zone — the same instant, two days', () => {
    const instant = new Date('2026-09-25T02:00:00.000Z');

    expect(todayIn('UTC', instant)).toBe('2026-09-25');
    expect(todayIn('America/Sao_Paulo', instant)).toBe('2026-09-24');
    expect(browserZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it.each([
    ['today', { from: '2026-09-24', to: '2026-09-24' }],
    ['yesterday', { from: '2026-09-23', to: '2026-09-23' }],
    ['7d', { from: '2026-09-18', to: '2026-09-24' }],
    ['30d', { from: '2026-08-26', to: '2026-09-24' }],
    ['month', { from: '2026-09-01', to: '2026-09-24' }],
    ['lastMonth', { from: '2026-08-01', to: '2026-08-31' }],
  ] as const)('resolves the preset %s', (preset, range) => {
    expect(rangeOf({ preset }, '2026-09-24')).toEqual(range);
  });

  it('takes a custom period as given, and fills a missing end from the last thirty days', () => {
    expect(
      rangeOf({ preset: 'custom', from: '2026-01-01', to: '2026-01-31' }, '2026-09-24'),
    ).toEqual({
      from: '2026-01-01',
      to: '2026-01-31',
    });
    expect(rangeOf({ preset: 'custom' }, '2026-09-24')).toEqual({
      from: '2026-08-26',
      to: '2026-09-24',
    });
    expect(rangeOf({ preset: 'custom', to: '2026-01-31' }, '2026-09-24')).toEqual({
      from: '2026-01-02',
      to: '2026-01-31',
    });
  });

  it('says what is wrong with a period before it is sent — S-76', () => {
    expect(rangeProblem({ from: '2026-09-02', to: '2026-09-01' })).toBe('order');
    expect(
      rangeProblem({ from: '2026-09-01', to: addDays('2026-09-01', MAX_RANGE_DAYS) }),
    ).toBeNull();
    expect(
      rangeProblem({ from: '2026-09-01', to: addDays('2026-09-01', MAX_RANGE_DAYS + 1) }),
    ).toBe('tooLong');
    expect(rangeProblem({ from: '2026-09-01', to: '2026-09-01' })).toBeNull();
  });
});
