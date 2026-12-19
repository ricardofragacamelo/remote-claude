import { Cron } from 'croner';

import type { ScheduleCalendar } from '@application/workflow';
import type { NextFire, Schedule } from '@domain/workflow';

/**
 * The next time of a schedule, by `croner` (plan 37, B-11, D-14) — only to **compute**: the job fires,
 * the library never holds a timer (`paused`). Checked before it was added: MIT, no dependencies, IANA
 * zones, and the two clock changes as the domain asks — the time skipped forward fires at the first
 * valid instant after it, the time repeated fires once, the first time (S-71, S-72).
 *
 * The cron arrives already read by the domain (`parseSchedule`): five plain fields, which `croner`
 * reads the way standard cron does (day of month OR day of week when both are restricted).
 */
export const cronerNextFire: NextFire = (schedule: Schedule, after: Date): Date | null =>
  new Cron(schedule.cron, { timezone: schedule.timezone, paused: true }).nextRun(after);

/**
 * The calendar of the schedules (plan 37, B-12): `croner` for the next time, and the zone the server
 * runs in **now** — the platform's, `TZ` included —, read at each activation that writes none (D-13).
 */
export const SCHEDULE_CALENDAR: ScheduleCalendar = {
  next: cronerNextFire,
  serverZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
};
