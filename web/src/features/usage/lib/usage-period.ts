/**
 * The days of the usage screen — a period is a pair of `YYYY-MM-DD`, inclusive, cut in the user's
 * zone (plan 16, D-05). Pure functions over day strings: a day is never a `Date` here, because a
 * `Date` is an instant, and the same instant is two different days in two zones.
 */

/** The longest period the backend sums in one go (`USAGE_RANGE_TOO_LONG` above it, S-76). */
export const MAX_RANGE_DAYS = 1_096;

/** The presets of the period filter, in the order the filter offers them (B-18). */
export const USAGE_PRESETS = [
  'today',
  'yesterday',
  '7d',
  '30d',
  'month',
  'lastMonth',
  'custom',
] as const;

export type UsagePreset = (typeof USAGE_PRESETS)[number];

/** A period, inclusive at both ends. */
export interface DayRange {
  readonly from: string;
  readonly to: string;
}

const DAY_MS = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The day as a UTC midnight — only ever used for arithmetic, never shown. */
function utcOf(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

/** The day of a UTC midnight. */
function dayOf(utc: number): string {
  return new Date(utc).toISOString().slice(0, 10);
}

/** Whether `value` is a real calendar day written `YYYY-MM-DD` — `2026-02-30` is not. */
export function isDay(value: unknown): value is string {
  return typeof value === 'string' && DAY_PATTERN.test(value) && dayOf(utcOf(value)) === value;
}

/** `day` moved by `count` days, either way. */
export function addDays(day: string, count: number): string {
  return dayOf(utcOf(day) + count * DAY_MS);
}

/** How many days lie from `from` to `to` — `0` for the same day, negative when `to` comes first. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcOf(to) - utcOf(from)) / DAY_MS);
}

/** The zone this browser is in — what the first visit records when the user has none (B-13). */
export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The day it is `now` in `timeZone`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  // Canadian English writes a day the way the contract does: `YYYY-MM-DD`.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** The first day of the month `day` is in. */
function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** The period a preset names, ending on `today` — `custom` is the caller's, and never asked here. */
function presetRange(preset: Exclude<UsagePreset, 'custom'>, today: string): DayRange {
  const lastMonthEnd = addDays(monthStart(today), -1);
  const ranges: Readonly<Record<Exclude<UsagePreset, 'custom'>, DayRange>> = {
    today: { from: today, to: today },
    yesterday: { from: addDays(today, -1), to: addDays(today, -1) },
    '7d': { from: addDays(today, -6), to: today },
    '30d': { from: addDays(today, -29), to: today },
    month: { from: monthStart(today), to: today },
    lastMonth: { from: monthStart(lastMonthEnd), to: lastMonthEnd },
  };

  return ranges[preset];
}

/**
 * The days a period filter names: a preset's, or the custom pair — a custom period missing an end
 * takes it from the last thirty days, the backend's own default, never an error.
 */
export function rangeOf(
  period: {
    readonly preset: UsagePreset;
    readonly from?: string | undefined;
    readonly to?: string | undefined;
  },
  today: string,
): DayRange {
  if (period.preset !== 'custom') {
    return presetRange(period.preset, today);
  }

  const to = period.to ?? today;
  return { from: period.from ?? addDays(to, -29), to };
}

/** What is wrong with a period before it is sent (S-76): the order of its ends, or its length. */
export type RangeProblem = 'order' | 'tooLong';

/** Why a period cannot be asked for, or `null` when it can. */
export function rangeProblem(range: DayRange): RangeProblem | null {
  const days = daysBetween(range.from, range.to);

  if (days < 0) {
    return 'order';
  }

  return days > MAX_RANGE_DAYS ? 'tooLong' : null;
}
