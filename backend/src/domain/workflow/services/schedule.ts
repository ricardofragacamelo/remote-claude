import { comparisonsOf } from './condition';
import type { Condition } from './condition';

/**
 * The time of a `schedule` trigger (plan 37, B-11, D-13): five cron fields — minute, hour, day of
 * month, month, day of week —, no seconds, read in an IANA zone; an empty zone is the server's.
 *
 * Reading the cron is done here, by hand and in full: what the editor's schedule builder writes (a
 * number, a list, a range, a step, `*`) and nothing else — no names, no `L`, no `@daily`, which the
 * library would take and the editor could not read back. Computing the next time is the library's
 * (D-14), behind {@link NextFire}: the domain says what it must do, the adapter which one does it.
 */

/** A schedule ready to compute: the cron as written and the zone in force. */
export interface Schedule {
  readonly cron: string;
  /** An IANA zone, as the platform names it — `America/Sao_Paulo`. */
  readonly timezone: string;
}

/** The part of the trigger a refusal points at. */
export type ScheduleField = 'cron' | 'timezone';

/**
 * Why a schedule was refused: not five fields, a field that is no cron, a value out of its range, a
 * date that never comes (the 31st of February), a zone that is not IANA.
 */
export type ScheduleProblem = 'fields' | 'syntax' | 'range' | 'never' | 'zone';

export type ScheduleReading =
  | { readonly kind: 'valid'; readonly schedule: Schedule }
  | { readonly kind: 'invalid'; readonly field: ScheduleField; readonly reason: ScheduleProblem };

/**
 * The first instant **strictly after** [after] at which [schedule] fires, or `null` when it never
 * does again (D-14). The time a clock change skips (spring forward) fires at the first valid instant
 * after it, once; the time it repeats (fall back) fires once, the first time (S-71, S-72).
 */
export type NextFire = (schedule: Schedule, after: Date) => Date | null;

/** The values one field of the cron may take. */
interface FieldRange {
  readonly min: number;
  readonly max: number;
}

/** Minute, hour, day of month, month, day of week (0 and 7 are both Sunday). */
const FIELDS: readonly FieldRange[] = [
  { min: 0, max: 59 },
  { min: 0, max: 23 },
  { min: 1, max: 31 },
  { min: 1, max: 12 },
  { min: 0, max: 7 },
];

/** The fields of a cron the schedule reads: the minutes, the days and months, the weekday as written. */
interface CronFields {
  readonly minutes: ReadonlySet<number>;
  readonly days: ReadonlySet<number>;
  readonly months: ReadonlySet<number>;
  readonly weekday: string;
}

/** One item of a field: `*`, `5` or `1-5`, with an optional `/step`. */
const ITEM = /^(\*|\d{1,2}(?:-\d{1,2})?)(?:\/(\d{1,2}))?$/;

/** An offset is a zone the platform takes and IANA does not name (`+03:00`, `UTC-3`). */
const OFFSET = /^(?:[+-]|(?:UTC|GMT)[+-])/i;

/** The first and the last value of an item: `*` is the whole range, `5/10` runs to its end. */
function boundsOf(base: string, stepped: boolean, range: FieldRange): readonly [number, number] {
  if (base === '*') {
    return [range.min, range.max];
  }
  const [from, to] = base.split('-').map(Number) as [number, number?];
  return [from, to ?? (stepped ? range.max : from)];
}

/** The values one item of a field names, or why it names none. */
function itemValues(item: string, range: FieldRange): number[] | ScheduleProblem {
  const match = ITEM.exec(item);
  if (match === null) {
    return 'syntax';
  }
  const stepText = match[2];
  const step = stepText === undefined ? 1 : Number(stepText);
  const [from, to] = boundsOf(match[1] as string, stepText !== undefined, range);
  if (step < 1 || from > to || from < range.min || to > range.max) {
    return 'range';
  }
  const values: number[] = [];
  for (let value = from; value <= to; value += step) {
    values.push(value);
  }
  return values;
}

/** Every value [text] names in its field, or why it names none. */
function fieldValues(text: string, range: FieldRange): ReadonlySet<number> | ScheduleProblem {
  const values = new Set<number>();
  for (const item of text.split(',')) {
    const named = itemValues(item, range);
    if (typeof named === 'string') {
      return named;
    }
    named.forEach((value) => values.add(value));
  }
  return values;
}

/** How many days [month] has at the most — February with its leap day. */
function longestMonth(month: number): number {
  return new Date(Date.UTC(2024, month, 0)).getUTCDate();
}

/**
 * Whether a day the cron names exists in a month it names. Only when the day of the week is `*`:
 * otherwise the cron fires on those weekdays too, and always comes (the OR of standard cron).
 */
function comes(fields: CronFields): boolean {
  const shortest = Math.min(...fields.days);
  return (
    fields.weekday !== '*' || [...fields.months].some((month) => shortest <= longestMonth(month))
  );
}

/** The five fields of [cron] read, or why they cannot be. */
function readCron(cron: string): CronFields | ScheduleProblem {
  const texts = cron.trim().split(/\s+/);
  if (texts.length !== FIELDS.length) {
    return 'fields';
  }
  const read = FIELDS.map((range, index) => fieldValues(texts[index] as string, range));
  const problem = read.find((values): values is ScheduleProblem => typeof values === 'string');
  if (problem !== undefined) {
    return problem;
  }
  const [minutes, , days, months] = read as [
    ReadonlySet<number>,
    unknown,
    ReadonlySet<number>,
    ReadonlySet<number>,
  ];
  const fields = { minutes, days, months, weekday: texts[4] as string };
  return comes(fields) ? fields : 'never';
}

/**
 * [name] as the platform names the IANA zone — `null` when it is none: an offset, or a name the
 * platform's time zone database does not know.
 */
export function ianaZone(name: string): string | null {
  if (OFFSET.test(name)) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;
  } catch {
    // RangeError: not a zone this platform knows — a refusal, which the caller reports.
    return null;
  }
}

/**
 * The trigger's `cron` and `timezone` read (B-11, D-13): five valid fields, and a zone that is IANA —
 * or, left empty, [serverZone], the server's at this moment.
 */
export function parseSchedule(
  cron: unknown,
  timezone: unknown,
  serverZone: string,
): ScheduleReading {
  const fields = typeof cron === 'string' ? readCron(cron) : 'fields';
  if (typeof fields === 'string') {
    return { kind: 'invalid', field: 'cron', reason: fields };
  }
  const written = typeof timezone === 'string' ? timezone.trim() : '';
  const zone = ianaZone(written === '' ? serverZone : written);
  if (zone === null) {
    return { kind: 'invalid', field: 'timezone', reason: 'zone' };
  }
  return { kind: 'valid', schedule: { cron: (cron as string).trim(), timezone: zone } };
}

/** The next time of [schedule] after [instant], by [next] (B-11) — `null` when it never comes. */
export function nextFireAfter(schedule: Schedule, instant: Date, next: NextFire): Date | null {
  return next(schedule, instant);
}

/**
 * The most times [cron] fires in any one hour (D-15): every minute its first field names. A window
 * of sixty minutes holds each minute of the hour once, whichever hours it straddles, and a clock
 * change only ever removes times or repeats an hour, never packs more into one.
 */
export function maxFiresPerHour(cron: string): number {
  const fields = readCron(cron);
  return typeof fields === 'string' ? 0 : fields.minutes.size;
}

/** The only thing a `schedule` has to filter on (B-11): when it fired. */
export const SCHEDULE_WHERE_ROOT = 'firedAt';

/**
 * The keys of a `where` a `schedule` trigger cannot have (S-75): a shortcut of a session or a folder,
 * or a comparison over anything but `firedAt` — a schedule has no session.
 */
export function scheduleWhereProblems(
  where: Condition,
  shortcuts: ReadonlySet<string>,
): readonly string[] {
  const shortcut = Object.keys(where).filter((key) => shortcuts.has(key));
  const rest = Object.fromEntries(Object.entries(where).filter(([key]) => !shortcuts.has(key)));
  const elsewhere = comparisonsOf(rest)
    .filter((comparison) => comparison.names?.[0] !== SCHEDULE_WHERE_ROOT)
    .map((comparison) => comparison.path);
  return [...shortcut, ...elsewhere];
}
