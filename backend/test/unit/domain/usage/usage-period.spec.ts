import { describe, expect, it } from 'vitest';

import {
  addDays,
  daysBetween,
  formatLocalDate,
  isTimeZone,
  localDateOf,
  nextPeriodStartDate,
  parseLocalDate,
  periodContaining,
  periodStartDate,
  previousPeriod,
  startOfDay,
} from '@domain/usage';

const at = (iso: string): Date => new Date(iso);

describe('UsagePeriod — plan 16, B-06', () => {
  it('starts a day of São Paulo at 03:00Z: the last millisecond is that day, midnight the next — S-16', () => {
    const day = periodContaining(at('2026-09-26T12:00:00Z'), 'America/Sao_Paulo', 'day');

    expect(day.start.toISOString()).toBe('2026-09-26T03:00:00.000Z');
    expect(day.end.toISOString()).toBe('2026-09-27T03:00:00.000Z');
    expect(formatLocalDate(localDateOf(at('2026-09-27T02:59:59.999Z'), 'America/Sao_Paulo'))).toBe(
      '2026-09-26',
    );
    expect(formatLocalDate(localDateOf(at('2026-09-27T03:00:00.000Z'), 'America/Sao_Paulo'))).toBe(
      '2026-09-27',
    );
  });

  it('cuts a 23-hour day in March and a 25-hour day in November in New York — S-17', () => {
    const spring = periodContaining(at('2026-03-08T15:00:00Z'), 'America/New_York', 'day');
    const autumn = periodContaining(at('2026-11-01T15:00:00Z'), 'America/New_York', 'day');
    const hours = (period: { start: Date; end: Date }): number =>
      (period.end.getTime() - period.start.getTime()) / 3_600_000;

    expect(hours(spring)).toBe(23);
    expect(hours(autumn)).toBe(25);
    expect(spring.start.toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(autumn.end.toISOString()).toBe('2026-11-02T05:00:00.000Z');
  });

  it('finds the first instant of a day whose midnight a change of hour skipped', () => {
    // Asia/Gaza springs forward at midnight in some years; Havana does on a Sunday at 00:00.
    const start = startOfDay({ year: 2026, month: 3, day: 8 }, 'America/Havana');

    expect(formatLocalDate(localDateOf(start, 'America/Havana'))).toBe('2026-03-08');
    expect(formatLocalDate(localDateOf(new Date(start.getTime() - 60_000), 'America/Havana'))).toBe(
      '2026-03-07',
    );
  });

  it.each([
    ['Asia/Kolkata', '2026-09-25T18:30:00.000Z'],
    ['Asia/Kathmandu', '2026-09-25T18:15:00.000Z'],
  ])('cuts the day of %s at the right minute — S-18', (zone, start) => {
    expect(periodContaining(at('2026-09-26T06:00:00Z'), zone, 'day').start.toISOString()).toBe(
      start,
    );
  });

  it('puts 31/01 23:30 local in January and 01/02 00:10 in February — S-19', () => {
    const zone = 'America/Sao_Paulo';
    const january = periodContaining(at('2027-02-01T02:30:00Z'), zone, 'month');
    const february = periodContaining(at('2027-02-01T03:10:00Z'), zone, 'month');

    expect(january.start.toISOString()).toBe('2027-01-01T03:00:00.000Z');
    expect(january.end.toISOString()).toBe('2027-02-01T03:00:00.000Z');
    expect(february.start.toISOString()).toBe('2027-02-01T03:00:00.000Z');
  });

  it('keeps the 29th of a leap February in its month — S-19', () => {
    const leap = periodContaining(at('2028-02-29T12:00:00Z'), 'UTC', 'month');

    expect(leap.start.toISOString()).toBe('2028-02-01T00:00:00.000Z');
    expect(leap.end.toISOString()).toBe('2028-03-01T00:00:00.000Z');
    expect(parseLocalDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseLocalDate('2027-02-29')).toBeNull();
  });

  it('begins a week on Monday, and the next one seven days later', () => {
    const sunday = { year: 2026, month: 11, day: 29 };

    expect(periodStartDate(sunday, 'week')).toEqual({ year: 2026, month: 11, day: 23 });
    expect(nextPeriodStartDate({ year: 2026, month: 11, day: 23 }, 'week')).toEqual({
      year: 2026,
      month: 11,
      day: 30,
    });
    expect(nextPeriodStartDate(sunday, 'day')).toEqual({ year: 2026, month: 11, day: 30 });
    expect(nextPeriodStartDate({ year: 2026, month: 12, day: 1 }, 'month')).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it('gives the period before, for the comparison of a card', () => {
    const today = periodContaining(at('2026-11-29T12:00:00Z'), 'UTC', 'day');
    expect(previousPeriod(today, 'UTC', 'day').start.toISOString()).toBe(
      '2026-11-28T00:00:00.000Z',
    );
  });

  it('tells a zone it knows from one it does not', () => {
    expect(isTimeZone('America/Sao_Paulo')).toBe(true);
    expect(isTimeZone('UTC')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
    expect(isTimeZone(' ')).toBe(false);
  });

  it('reads and writes a day, moves it and counts the days between', () => {
    expect(parseLocalDate('2026-1-2')).toBeNull();
    expect(addDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
    expect(daysBetween({ year: 2026, month: 1, day: 1 }, { year: 2026, month: 1, day: 1 })).toBe(1);
    expect(daysBetween({ year: 2026, month: 1, day: 1 }, { year: 2026, month: 12, day: 31 })).toBe(
      365,
    );
  });
});
