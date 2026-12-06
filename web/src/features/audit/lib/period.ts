import type { AuditSearch, PeriodPreset } from './audit-search';

/** A period of the trail: `from` included, `to` excluded, either open. */
export interface Period {
  readonly from: Date | null;
  readonly to: Date | null;
}

/**
 * The period of a preset, in the browser's time zone (plan 14, B-18, S-80). "Today" starts at the
 * local midnight, built by calendar fields so a day of the change of summer time is still today, from
 * its first second — never `now - 24h`. The days of "7 days" and "30 days" are calendar days, today
 * included. Every preset is open at the end.
 */
export function presetPeriod(preset: Exclude<PeriodPreset, 'custom'>, now: Date): Period {
  switch (preset) {
    case 'hour':
      return { from: new Date(now.getTime() - 3_600_000), to: null };
    case 'today':
      return { from: localMidnight(now, 0), to: null };
    case '7d':
      return { from: localMidnight(now, 6), to: null };
    default:
      return { from: localMidnight(now, 29), to: null };
  }
}

/** The local midnight `daysBack` calendar days before `now`'s. */
function localMidnight(now: Date, daysBack: number): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack, 0, 0, 0, 0);
}

/** The period the search asks for: its preset, or its custom bounds. */
export function periodOf(search: AuditSearch, now: Date): Period {
  if (search.preset !== undefined && search.preset !== 'custom') {
    return presetPeriod(search.preset, now);
  }
  return {
    from: search.from === undefined ? null : new Date(search.from),
    to: search.to === undefined ? null : new Date(search.to),
  };
}

/** Whether the period is closed in the past — then nothing new can enter it (S-108). */
export function isClosedInThePast(period: Period, now: Date): boolean {
  return period.to !== null && period.to.getTime() <= now.getTime();
}
