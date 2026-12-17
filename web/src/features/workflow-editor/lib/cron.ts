/**
 * The schedules a person picks without writing cron — each read from and written back to the five
 * parts the format keeps (minute, hour, day of the month, month, weekday). Anything else is `custom`,
 * written by hand.
 */
export const SCHEDULE_MODES = [
  'everyMinutes',
  'hourly',
  'daily',
  'weekdays',
  'weekly',
  'monthly',
  'custom',
] as const;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];

export interface Schedule {
  readonly mode: ScheduleMode;
  /** Every how many minutes, for `everyMinutes`. */
  readonly interval: number;
  readonly minute: number;
  readonly hour: number;
  /** The weekdays of `weekly`, 0 (Sunday) to 6. */
  readonly days: readonly number[];
  /** The day of the month of `monthly`. */
  readonly dayOfMonth: number;
  /** The expression as written, for `custom`. */
  readonly text: string;
}

export const DEFAULT_SCHEDULE: Schedule = {
  mode: 'daily',
  interval: 15,
  minute: 0,
  hour: 9,
  days: [1],
  dayOfMonth: 1,
  text: '',
};

const NUMBER = /^\d{1,2}$/;

function numberIn(text: string | undefined, max: number): number | null {
  if (text === undefined || !NUMBER.test(text)) return null;
  const value = Number(text);
  return value <= max ? value : null;
}

/** The weekdays of a list like `1,3,5` — `null` when it is anything else (a range, a name). */
function daysOf(text: string): readonly number[] | null {
  const days = text.split(',').map((day) => numberIn(day, 6));
  return days.every((day) => day !== null) ? [...new Set(days as number[])].sort() : null;
}

/** A schedule a fixed time of day decides: daily, weekdays, weekly or monthly. */
function timed(
  minute: number,
  hour: number,
  dayOfMonth: string,
  weekday: string,
): Partial<Schedule> | null {
  if (dayOfMonth === '*' && weekday === '*') return { mode: 'daily', minute, hour };
  if (dayOfMonth === '*' && weekday === '1-5') return { mode: 'weekdays', minute, hour };
  const days = dayOfMonth === '*' ? daysOf(weekday) : null;
  if (days !== null) return { mode: 'weekly', minute, hour, days };
  const day = weekday === '*' ? numberIn(dayOfMonth, 31) : null;
  return day !== null && day > 0 ? { mode: 'monthly', minute, hour, dayOfMonth: day } : null;
}

/** The five parts of a cron expression, when it has five and its month is any. */
interface Parts {
  readonly minute: string;
  readonly hour: string;
  readonly dayOfMonth: string;
  readonly weekday: string;
}

function partsOf(text: string): Parts | null {
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 5 || parts[3] !== '*') return null;
  const [minute = '', hour = '', dayOfMonth = '', , weekday = ''] = parts;
  return { minute, hour, dayOfMonth, weekday };
}

/** A schedule that does not depend on the hour: every few minutes, or every hour. */
function hourless(parts: Parts): Partial<Schedule> | null {
  if (parts.hour !== '*' || parts.dayOfMonth !== '*' || parts.weekday !== '*') return null;
  const every = /^\*\/(\d{1,2})$/.exec(parts.minute);
  if (every !== null) return { mode: 'everyMinutes', interval: Number(every[1]) };
  const minute = numberIn(parts.minute, 59);
  return minute === null ? null : { mode: 'hourly', minute };
}

/** A schedule at a fixed time of day — or `null`. */
function atTime(parts: Parts): Partial<Schedule> | null {
  const minute = numberIn(parts.minute, 59);
  const hour = numberIn(parts.hour, 23);
  if (minute === null || hour === null) return null;
  return timed(minute, hour, parts.dayOfMonth, parts.weekday);
}

/** The parts of [text] as one of the {@link SCHEDULE_MODES} — `custom` when none reads it. */
export function scheduleOf(text: string): Schedule {
  const parts = partsOf(text);
  const found = parts === null ? null : (hourless(parts) ?? atTime(parts));
  return found === null
    ? { ...DEFAULT_SCHEDULE, mode: 'custom', text }
    : { ...DEFAULT_SCHEDULE, ...found, text };
}

/** The cron expression of [schedule]. */
export function cronOf(schedule: Schedule): string {
  const { minute, hour } = schedule;
  const at = `${String(minute)} ${String(hour)}`;
  switch (schedule.mode) {
    case 'everyMinutes':
      return `*/${String(schedule.interval)} * * * *`;
    case 'hourly':
      return `${String(minute)} * * * *`;
    case 'daily':
      return `${at} * * *`;
    case 'weekdays':
      return `${at} * * 1-5`;
    case 'weekly':
      return `${at} * * ${schedule.days.join(',')}`;
    case 'monthly':
      return `${at} ${String(schedule.dayOfMonth)} * *`;
    case 'custom':
      return schedule.text;
  }
}

/** `HH:MM`, as a time control takes it. */
export function clockOf(schedule: Pick<Schedule, 'hour' | 'minute'>): string {
  return `${String(schedule.hour).padStart(2, '0')}:${String(schedule.minute).padStart(2, '0')}`;
}

/** The names of the weekdays in [locale], Sunday first — `short` for the toggles, `long` to read. */
export function weekdayNames(locale: string, width: 'short' | 'long'): readonly string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' });
  // 2023-01-01 was a Sunday.
  return [0, 1, 2, 3, 4, 5, 6].map((day) => format.format(Date.UTC(2023, 0, 1 + day)));
}
