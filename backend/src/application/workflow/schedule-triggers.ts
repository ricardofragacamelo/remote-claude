import type { Clock } from '@domain/shared';
import { nextFireAfter, parseSchedule } from '@domain/workflow';
import type { NextFire } from '@domain/workflow';
import type { WorkflowActivations, WorkflowChanges } from './ports/workflow-activations.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type {
  ScheduleView,
  StoredSchedule,
  WorkflowSchedules,
} from './ports/workflow-schedules.port';
import type { IndexedWorkflow, TriggerIndex } from './trigger-index';

/** What a schedule needs beyond the domain: the next time, and the server's zone now (D-13, D-14). */
export interface ScheduleCalendar {
  readonly next: NextFire;
  /** The zone of the server at this moment — what an empty `timezone` is, read at each activation. */
  serverZone(): string;
}

/** [schedule] as the clients get it — no next time while the owner's switch is on. */
export function scheduleViewOf(schedule: StoredSchedule, paused: boolean): ScheduleView {
  return {
    cron: schedule.cron,
    timezone: schedule.timezone,
    nextFireAt: paused ? null : schedule.nextFireAt.toISOString(),
    lastFiredAt: schedule.lastFiredAt?.toISOString() ?? null,
    missed: schedule.missed.map((miss) => ({
      at: miss.at.toISOString(),
      reason: miss.reason,
      skipped: miss.skipped,
    })),
  };
}

/**
 * The schedules of the workflows that are on (plan 37, B-12): heard as a workflow is turned on, off
 * or deleted, after the index of the triggers. Activating a version with a `schedule` writes its row,
 * the next time counted from **now** (S-76) in the zone in force — the one written, or the server's
 * at this moment (D-13, S-115); turning it off, deleting it, or activating a version with another
 * trigger removes it (S-77, S-78). The same version active again keeps its row (S-79). The global
 * switch never touches a row: the job looks at it and records the time as missed (S-80).
 */
export class ScheduleTriggers implements WorkflowActivations {
  constructor(
    private readonly index: TriggerIndex,
    private readonly schedules: WorkflowSchedules,
    private readonly calendar: ScheduleCalendar,
    private readonly clock: Clock,
    private readonly workflows: Pick<WorkflowRepository, 'paused'>,
    private readonly changes: WorkflowChanges,
  ) {}

  admit(): void {
    // Nothing to refuse: the validation already said the schedule is one, and a row costs nothing.
  }

  async changed(workflowId: string): Promise<void> {
    const entry = this.scheduled(this.index.entry(workflowId));
    if (entry === null) {
      await this.schedules.remove(workflowId);
      return;
    }
    const current = await this.schedules.find(workflowId);
    if (current?.version !== entry.version) {
      await this.write(entry);
    }
  }

  /**
   * At boot, after the index (B-12): a row for every scheduled workflow that is on and has none — or
   * has one of another version —, and no row for a workflow that is not. A row that stays keeps its
   * `next_fire_at`, however far in the past: what passed while the backend was down is the job's to
   * skip and record (D-05).
   */
  async startAll(): Promise<void> {
    const entries = new Map(
      this.index.entriesFor('schedule').map((entry) => [entry.workflowId, entry]),
    );
    const stored = await this.schedules.all();
    for (const schedule of stored) {
      if (!entries.has(schedule.workflowId)) {
        await this.schedules.remove(schedule.workflowId);
      }
    }
    const versions = new Map(stored.map((schedule) => [schedule.workflowId, schedule.version]));
    for (const entry of entries.values()) {
      if (versions.get(entry.workflowId) !== entry.version) {
        await this.write(entry);
      }
    }
  }

  /** [entry] when it is on and has a `schedule` — `null` for anything else. */
  private scheduled(entry: IndexedWorkflow | null): IndexedWorkflow | null {
    return entry?.definition.trigger.on === 'schedule' ? entry : null;
  }

  /** The row of [entry], from now; none when its schedule no longer reads or never comes again. */
  private async write(entry: IndexedWorkflow): Promise<void> {
    const fields = entry.definition.trigger.fields;
    const reading = parseSchedule(fields['cron'], fields['timezone'], this.calendar.serverZone());
    const now = this.clock.now();
    const next =
      reading.kind === 'valid' ? nextFireAfter(reading.schedule, now, this.calendar.next) : null;
    if (reading.kind !== 'valid' || next === null) {
      await this.schedules.remove(entry.workflowId);
      return;
    }
    const stored = await this.schedules.put({
      workflowId: entry.workflowId,
      userId: entry.userId,
      version: entry.version,
      cron: reading.schedule.cron,
      timezone: reading.schedule.timezone,
      nextFireAt: next,
      evaluatedAt: now,
    });
    const paused = await this.workflows.paused(entry.userId);
    this.changes.changed(
      entry.userId,
      entry.workflowId,
      'rescheduled',
      entry.version,
      scheduleViewOf(stored, paused),
    );
  }
}

/**
 * The schedules as the screens read them (plan 37, B-14): with the list of a person's workflows, and
 * with one of them — only the caller's own, and no next time while their switch is on.
 */
export class WorkflowScheduleReads {
  constructor(
    private readonly schedules: WorkflowSchedules,
    private readonly workflows: Pick<WorkflowRepository, 'paused'>,
  ) {}

  /** The schedule of each of [userId]'s workflows that has one, by workflow. */
  async ofUser(userId: string): Promise<ReadonlyMap<string, ScheduleView>> {
    const [schedules, paused] = await Promise.all([
      this.schedules.ofUser(userId),
      this.workflows.paused(userId),
    ]);
    return new Map(
      schedules.map((schedule) => [schedule.workflowId, scheduleViewOf(schedule, paused)]),
    );
  }

  /** The schedule of [workflowId] — `null` when it has none, or it is not [userId]'s. */
  async of(workflowId: string, userId: string): Promise<ScheduleView | null> {
    const schedule = await this.schedules.find(workflowId);
    if (schedule?.userId !== userId) {
      return null;
    }
    return scheduleViewOf(schedule, await this.workflows.paused(userId));
  }
}
