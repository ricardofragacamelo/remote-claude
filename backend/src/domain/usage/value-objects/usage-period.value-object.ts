/** A day of a calendar, with no zone: what "the 31st of January" means before a zone places it. */
export interface LocalDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** The length of the periods an aggregation or a budget is cut in. */
export type Granularity = 'day' | 'week' | 'month';

/** A half-open stretch of time: from [start], inclusive, to [end], exclusive. */
export interface Period {
  readonly start: Date;
  readonly end: Date;
}

const MINUTE_MS = 60_000;

/** Every zone is within fifteen hours of UTC — the window the first instant of a day is searched in. */
const SEARCH_MINUTES = 15 * 60;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** One formatter per zone, kept: building one costs more than every other step here together. */
function formatterOf(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);

  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    formatters.set(timeZone, formatter);
  }

  return formatter;
}

/** Whether [timeZone] is an IANA name this runtime knows (`America/Sao_Paulo`, `UTC`). */
export function isTimeZone(timeZone: string): boolean {
  if (timeZone.trim() === '') {
    return false;
  }

  try {
    formatterOf(timeZone);
    return true;
  } catch {
    // A `RangeError` is the runtime's way of saying the zone does not exist — that is the answer.
    return false;
  }
}

/** The calendar day [instant] falls on in [timeZone]. */
export function localDateOf(instant: Date, timeZone: string): LocalDate {
  const parts = formatterOf(timeZone).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((candidate) => candidate.type === type)?.value);

  return { year: part('year'), month: part('month'), day: part('day') };
}

/** [a] compared with [b]: negative when it comes first. */
export function compareDates(a: LocalDate, b: LocalDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** [date] moved by [days] (negative goes back), across months and years. */
export function addDays(date: LocalDate, days: number): LocalDate {
  const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

/** [date] moved by [months], kept on the 1st — what a month period needs and nothing more. */
function firstOfMonth(date: LocalDate, months: number): LocalDate {
  const moved = new Date(Date.UTC(date.year, date.month - 1 + months, 1));
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: 1 };
}

/**
 * The first instant of [date] in [timeZone].
 *
 * Searched, not computed from an offset: on the day a zone springs forward at midnight, midnight
 * does not exist and the day begins at 01:00; around a change, the offset of the evening before is
 * not the offset of the morning. The local day only ever moves forward as time does, so the first
 * minute whose day is [date] is found by halving the thirty hours it must be in — on the minute,
 * which is the finest step any zone changes at (`Asia/Kathmandu` is +05:45).
 */
export function startOfDay(date: LocalDate, timeZone: string): Date {
  const utcMidnight = Date.UTC(date.year, date.month - 1, date.day);
  let low = -SEARCH_MINUTES;
  let high = SEARCH_MINUTES;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const local = localDateOf(new Date(utcMidnight + middle * MINUTE_MS), timeZone);

    if (compareDates(local, date) >= 0) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }

  return new Date(utcMidnight + low * MINUTE_MS);
}

/** The first day of the period of [granularity] that [date] is in — weeks begin on Monday (ISO). */
export function periodStartDate(date: LocalDate, granularity: Granularity): LocalDate {
  switch (granularity) {
    case 'day':
      return date;
    case 'week': {
      const weekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
      return addDays(date, -((weekday + 6) % 7));
    }
    case 'month':
      return firstOfMonth(date, 0);
  }
}

/** The first day of the period after the one that begins on [start]. */
export function nextPeriodStartDate(start: LocalDate, granularity: Granularity): LocalDate {
  switch (granularity) {
    case 'day':
      return addDays(start, 1);
    case 'week':
      return addDays(start, 7);
    case 'month':
      return firstOfMonth(start, 1);
  }
}

/**
 * The period of [granularity] that [instant] belongs to, in [timeZone] — the day, the ISO week or
 * the month it falls in, as the two instants that bound it. A day of a change of hour is 23 or 25
 * hours long, and still one day (S-17).
 */
export function periodContaining(
  instant: Date,
  timeZone: string,
  granularity: Granularity,
): Period {
  const start = periodStartDate(localDateOf(instant, timeZone), granularity);

  return {
    start: startOfDay(start, timeZone),
    end: startOfDay(nextPeriodStartDate(start, granularity), timeZone),
  };
}

/** The period of the same [granularity] right before [period] — what a card compares with. */
export function previousPeriod(period: Period, timeZone: string, granularity: Granularity): Period {
  return periodContaining(new Date(period.start.getTime() - MINUTE_MS), timeZone, granularity);
}

/** `YYYY-MM-DD`, the way an export and a series name a day. */
export function formatLocalDate(date: LocalDate): string {
  const pad = (value: number, width: number): string => String(value).padStart(width, '0');
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
}

/** A `YYYY-MM-DD` as a {@link LocalDate}, or `null` when it is not a real day of the calendar. */
export function parseLocalDate(text: string): LocalDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);

  if (match === null) {
    return null;
  }

  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  return compareDates(addDays(date, 0), date) === 0 ? date : null;
}

/** Days from [from] to [to], counting both — `1` for the same day. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  const utc = (date: LocalDate): number => Date.UTC(date.year, date.month - 1, date.day);
  return Math.round((utc(to) - utc(from)) / 86_400_000) + 1;
}
