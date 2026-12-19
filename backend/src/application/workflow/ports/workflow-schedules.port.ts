/**
 * Why a time of a `schedule` did not fire (plan 37, B-13, D-05): the backend was down (or the job
 * could not look) — `backendDown` —, a run was still going under `concurrency: skip`, every workflow
 * of the owner was paused, the runs of the last hour reached `maxRunsPerHour`, or another run held
 * the folder the run works in.
 */
export type ScheduleMissReason =
  'backendDown' | 'concurrency' | 'paused' | 'rate' | 'workspaceBusy';

/** One record of times that did not fire: the newest of them, and how many earlier it stands for. */
export interface ScheduleMiss {
  readonly at: Date;
  readonly reason: ScheduleMissReason;
  readonly skipped: number;
}

/** The most misses a schedule keeps — the rest is in the trail (B-14, S-92). */
export const MAX_SCHEDULE_MISSES = 20;

/** The schedule of the active version of a workflow, as the activation wrote it (B-12). */
export interface NewSchedule {
  readonly workflowId: string;
  readonly userId: string;
  /** The number of the active version it was computed for. */
  readonly version: number;
  readonly cron: string;
  /** The zone in force — the one written, or the server's at activation (D-13). */
  readonly timezone: string;
  readonly nextFireAt: Date;
  /** When it was written — the job has looked at it as of then. */
  readonly evaluatedAt: Date;
}

/** A schedule as it is now: what the activation wrote, and what the job did since. */
export interface StoredSchedule extends Omit<NewSchedule, 'evaluatedAt'> {
  readonly lastFiredAt: Date | null;
  /** The last time the job looked at it — a gap longer than a few ticks is a backend that was down. */
  readonly lastEvaluatedAt: Date;
  /** The newest first, at most {@link MAX_SCHEDULE_MISSES}. */
  readonly missed: readonly ScheduleMiss[];
}

/** What a pass of the job does to a schedule it handled: the next time, and what happened to this one. */
export interface ScheduleMove {
  readonly nextFireAt: Date;
  readonly evaluatedAt: Date;
  /** The time that fired, when one did — `last_fired_at`. */
  readonly firedAt: Date | null;
  /** The whole list of misses after this pass, the newest first — unchanged when none was added. */
  readonly missed: readonly ScheduleMiss[];
}

/** `workflow_schedules` (plan 37, B-12, migration `0059`). */
export interface WorkflowSchedules {
  find(workflowId: string): Promise<StoredSchedule | null>;
  /** The schedules of [userId]'s workflows. */
  ofUser(userId: string): Promise<readonly StoredSchedule[]>;
  /** Every schedule — what the boot sets right against the workflows that are on. */
  all(): Promise<readonly StoredSchedule[]>;
  /** The schedules whose next time is [now] or before. */
  due(now: Date): Promise<readonly StoredSchedule[]>;
  /** Writes [schedule] in place of whatever the workflow had: the misses and the last time go. */
  put(schedule: NewSchedule): Promise<StoredSchedule>;
  /** Removes the schedule of [workflowId]; `false` when it had none. */
  remove(workflowId: string): Promise<boolean>;
  /**
   * Moves the schedule on, only if it still is at [expected] — the `next_fire_at` and the `version` a
   * pass read (S-83). `null` when another pass, or an activation, moved it first.
   */
  move(
    expected: Pick<StoredSchedule, 'workflowId' | 'nextFireAt' | 'version'>,
    move: ScheduleMove,
  ): Promise<StoredSchedule | null>;
  /** The job looked at every schedule not yet due at [now] — its `last_evaluated_at`. */
  looked(now: Date): Promise<number>;
}

/** A time that did not fire, as the clients get it (B-14). */
export interface ScheduleMissView {
  readonly at: string;
  readonly reason: ScheduleMissReason;
  readonly skipped: number;
}

/** The schedule of the active version, as the clients get it (B-14): the contract's `schedule`. */
export interface ScheduleView {
  readonly cron: string;
  readonly timezone: string;
  /** `null` while every workflow of the owner is paused — nothing fires then. */
  readonly nextFireAt: string | null;
  readonly lastFiredAt: string | null;
  readonly missed: readonly ScheduleMissView[];
}

/** The token of {@link WorkflowSchedules}. */
export const WORKFLOW_SCHEDULES = Symbol('WorkflowSchedules');
