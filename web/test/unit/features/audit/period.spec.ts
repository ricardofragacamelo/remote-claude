import { describe, expect, it } from 'vitest';

import { isClosedInThePast, periodOf, presetPeriod } from '@/features/audit/lib/period';

/** The presets of the period, in the browser's time zone — plan 14, B-18, S-80. */
describe('the period of a preset', () => {
  const now = new Date(2026, 11, 5, 15, 30, 0);

  it('the last hour, open at the end', () => {
    expect(presetPeriod('hour', now)).toEqual({
      from: new Date(now.getTime() - 3_600_000),
      to: null,
    });
  });

  it('today from the local midnight; 7 and 30 days count today', () => {
    expect(presetPeriod('today', now).from).toEqual(new Date(2026, 11, 5));
    expect(presetPeriod('7d', now).from).toEqual(new Date(2026, 10, 29));
    expect(presetPeriod('30d', now).from).toEqual(new Date(2026, 10, 6));
  });

  it('today on the day the clock changes is still from its first second', () => {
    // Built from the calendar, never as now − 24 h: the day of a change has 23 or 25 hours.
    const changeDay = new Date(2026, 9, 18, 12, 0, 0);
    const from = presetPeriod('today', changeDay).from;

    expect(from?.getDate()).toBe(18);
    expect(from?.getHours()).toBe(0);
  });

  it('a custom period is its bounds, from included and to excluded', () => {
    expect(periodOf({ from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z' }, now)).toEqual({
      from: new Date('2026-12-01T00:00:00Z'),
      to: new Date('2026-12-02T00:00:00Z'),
    });
    expect(periodOf({ preset: 'custom' }, now)).toEqual({ from: null, to: null });
    expect(periodOf({ preset: 'today' }, now).from).toEqual(new Date(2026, 11, 5));
  });

  it('a period closed in the past is one nothing new can enter — S-108', () => {
    expect(isClosedInThePast({ from: null, to: new Date(2026, 11, 4) }, now)).toBe(true);
    expect(isClosedInThePast({ from: null, to: null }, now)).toBe(false);
    expect(isClosedInThePast({ from: null, to: new Date(2026, 11, 6) }, now)).toBe(false);
  });
});
