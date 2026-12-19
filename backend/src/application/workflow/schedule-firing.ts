import type { Clock } from '@domain/shared';
import type { NextFire, Schedule } from '@domain/workflow';
import type { DiscardReason } from './admission';
import type { WorkflowTrail } from './ports/run-engine.port';
import type { ScheduleNotices, WorkflowChanges } from './ports/workflow-activations.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { WorkflowRunRepository } from './ports/workflow-run.repository';
import { MAX_SCHEDULE_MISSES } from './ports/workflow-schedules.port';
import type {
  ScheduleMiss,
  ScheduleMissReason,
  StoredSchedule,
  WorkflowSchedules,
} from './ports/workflow-schedules.port';
import { scheduleViewOf } from './schedule-triggers';
import type { IndexedWorkflow, TriggerIndex } from './trigger-index';
import type { WorkflowTriggers } from './workflow-triggers';

/** The most due times one pass counts of a schedule; past it, it jumps to the next one after now. */
export const MAX_DUE_TIMES = 100_000;

/** How long without a look at a schedule is a backend that was down: three ticks, and a minute. */
export function stallLimitMs(tickMs: number): number {
  return 3 * tickMs + 60_000;
}

/** The event a time of a schedule fires as — the key that keeps it from firing twice (S-82). */
export function scheduleEventId(workflowId: string, at: Date): string {
  return `schedule:${workflowId}:${at.toISOString()}`;
}

/** The times of a schedule that came due by now: the first, the latest, how many, and the next one. */
export interface DueTimes {
  readonly first: Date;
  readonly latest: Date;
  readonly count: number;
  /** The first time after now — `null` when the schedule never comes again. */
  readonly following: Date | null;
}

/** Every time of [schedule] from [first] up to [now], counted — at most {@link MAX_DUE_TIMES}. */
export function dueTimes(schedule: Schedule, first: Date, now: Date, next: NextFire): DueTimes {
  let latest = first;
  let count = 1;
  let following = next(schedule, first);
  while (following !== null && following <= now && count < MAX_DUE_TIMES) {
    latest = following;
    count += 1;
    following = next(schedule, following);
  }
  if (following !== null && following <= now) {
    following = next(schedule, now);
  }
  return { first, latest, count, following };
}

/** The reason a refusal of the admission is recorded with — every one but `duplicate` (B-13). */
const MISS_OF: Readonly<Record<Exclude<DiscardReason, 'duplicate'>, ScheduleMissReason>> = {
  concurrency: 'concurrency',
  rate: 'rate',
  workspaceBusy: 'workspaceBusy',
  // The queue of the switch was full: the switch is why it did not run.
  heldFull: 'paused',
  // A limit of the workflow. Never for a schedule, whose fact has no depth — kept for the type.
  depth: 'rate',
};

/** What happened to one due schedule in a pass. */
export type PassOutcome = 'fired' | 'missed' | 'passed' | 'raced' | 'ended';

/** What a pass did, by outcome. */
export type PassReport = Readonly<Record<PassOutcome, number>>;

/** What one due schedule ends as: the time that fired, and the miss to record. */
interface Decision {
  readonly firedAt: Date | null;
  readonly miss: ScheduleMiss | null;
}

const NOTHING: Decision = { firedAt: null, miss: null };

/** Who the firing talks to. */
export interface ScheduleFiringPorts {
  readonly schedules: WorkflowSchedules;
  /** The runs, by the key of their trigger — the one a time fired with (S-82). */
  readonly runs: Pick<WorkflowRunRepository, 'runOfKey'>;
  readonly index: TriggerIndex;
  readonly triggers: Pick<WorkflowTriggers, 'onFact'>;
  readonly workflows: Pick<WorkflowRepository, 'paused'>;
  readonly next: NextFire;
  readonly clock: Clock;
  readonly notices: ScheduleNotices;
  readonly trail: WorkflowTrail;
  readonly changes: WorkflowChanges;
  /** The cadence of the job now — how long a gap means the backend was down. */
  readonly tickMs: () => number;
}

/**
 * The times of the schedules that came due (plan 37, B-13), one pass at a time. Each time fires
 * through the trigger path of plan 32 with the event `schedule:<workflow>:<time>`, whose key keeps a
 * restart in the middle of a pass from firing it twice (S-82); the row moves on by a conditional
 * update, so two passes never both record it (S-83).
 *
 * A time that passed while the backend was down — before this boot, on a row the job had not looked
 * at for a while, or one of several due at once — is **skipped and recorded**, never run late (D-05):
 * the newest of them, with how many others (S-84). A time the switch, the concurrency or the rate
 * kept from running is recorded with that reason (S-80, S-86, S-88). Every miss is told in the centre
 * and written in the trail (S-85); every pass that moves a schedule says so to the screens (B-14).
 */
export class ScheduleFiring {
  private since: Date | null = null;

  constructor(private readonly ports: ScheduleFiringPorts) {}

  /** The backend is up as of [at], its schedules set right: a time before it passed while it was down. */
  begin(at: Date): void {
    this.since = at;
  }

  /**
   * One pass over the schedules due now — none before {@link begin}, while the boot is still setting
   * them right. Throws what the database throws; the job logs it.
   */
  async pass(): Promise<PassReport> {
    const report: Record<PassOutcome, number> = {
      fired: 0,
      missed: 0,
      passed: 0,
      raced: 0,
      ended: 0,
    };
    const since = this.since;
    if (since === null) {
      return report;
    }
    const now = this.ports.clock.now();
    for (const schedule of await this.ports.schedules.due(now)) {
      report[await this.handle(schedule, now, since)] += 1;
    }
    await this.ports.schedules.looked(now);
    return report;
  }

  private async handle(schedule: StoredSchedule, now: Date, since: Date): Promise<PassOutcome> {
    const entry = this.ports.index.entry(schedule.workflowId);
    const times = dueTimes(schedule, schedule.nextFireAt, now, this.ports.next);
    if (times.following === null) {
      await this.ports.schedules.remove(schedule.workflowId);
      return 'ended';
    }
    const paused = await this.ports.workflows.paused(schedule.userId);
    const decision =
      entry === null || entry.version !== schedule.version
        ? NOTHING
        : await this.decide(entry, schedule, times, { now, since, paused });
    const moved = await this.ports.schedules.move(schedule, {
      nextFireAt: times.following,
      evaluatedAt: now,
      firedAt: decision.firedAt,
      missed:
        decision.miss === null
          ? schedule.missed
          : [decision.miss, ...schedule.missed].slice(0, MAX_SCHEDULE_MISSES),
    });
    if (moved === null) {
      return 'raced';
    }
    if (entry !== null && decision.miss !== null) {
      await this.missed(entry, decision.miss);
    }
    this.ports.changes.changed(
      schedule.userId,
      schedule.workflowId,
      'rescheduled',
      schedule.version,
      scheduleViewOf(moved, paused),
    );
    return outcomeOf(decision);
  }

  /** What becomes of the due times of [schedule]: skipped while down, or fired now — or not. */
  private async decide(
    entry: IndexedWorkflow,
    schedule: StoredSchedule,
    times: DueTimes,
    moment: { readonly now: Date; readonly since: Date; readonly paused: boolean },
  ): Promise<Decision> {
    if (this.wasDown(schedule, times, moment)) {
      return this.skipped(schedule, times);
    }
    if (moment.paused) {
      return { firedAt: null, miss: { at: times.latest, reason: 'paused', skipped: 0 } };
    }
    return this.fire(entry, times.latest);
  }

  /** Whether the due times passed while the backend, or its job, was not looking (D-05). */
  private wasDown(
    schedule: StoredSchedule,
    times: DueTimes,
    moment: { readonly now: Date; readonly since: Date },
  ): boolean {
    const unseen = moment.now.getTime() - schedule.lastEvaluatedAt.getTime();
    return (
      times.count > 1 || times.first < moment.since || unseen > stallLimitMs(this.ports.tickMs())
    );
  }

  /**
   * The times that passed while it was down, as one miss — except the first, when its run was created
   * just before the backend went down and the row never moved on (S-82): that one fired.
   */
  private async skipped(schedule: StoredSchedule, times: DueTimes): Promise<Decision> {
    const firstRun = await this.ports.runs.runOfKey({
      workflowId: schedule.workflowId,
      eventId: scheduleEventId(schedule.workflowId, times.first),
    });
    const firstFired = firstRun !== null;
    const missed = times.count - (firstFired ? 1 : 0);
    return {
      firedAt: firstFired ? times.first : null,
      miss: missed === 0 ? null : { at: times.latest, reason: 'backendDown', skipped: missed - 1 },
    };
  }

  /** [at] through the trigger path (plan 32): a run, a refusal recorded as a miss, or no match. */
  private async fire(entry: IndexedWorkflow, at: Date): Promise<Decision> {
    const outcomes = await this.ports.triggers.onFact({
      on: 'schedule',
      eventId: scheduleEventId(entry.workflowId, at),
      userId: entry.userId,
      depth: 0,
      workflowId: entry.workflowId,
      data: { firedAt: at.toISOString() },
    });
    const outcome = outcomes.find((each) => each.workflowId === entry.workflowId)?.outcome;
    if (outcome === undefined) {
      // Its `where` said no to this time: nothing ran, and nothing was missed.
      return NOTHING;
    }
    if (outcome.kind === 'discarded' && outcome.reason !== 'duplicate') {
      return { firedAt: null, miss: { at, reason: MISS_OF[outcome.reason], skipped: 0 } };
    }
    return { firedAt: at, miss: null };
  }

  /** A miss told in the centre and written in the trail (S-85). */
  private async missed(entry: IndexedWorkflow, miss: ScheduleMiss): Promise<void> {
    this.ports.notices.scheduleMissed(entry.userId, entry.workflowId, entry.name, miss);
    await this.ports.trail.record({
      userId: entry.userId,
      kind: 'workflow.scheduleMissed',
      subjectId: entry.workflowId,
      subjectLabel: entry.name,
      details: {
        version: entry.version,
        at: miss.at.toISOString(),
        reason: miss.reason,
        skipped: miss.skipped,
      },
      at: this.ports.clock.now(),
    });
  }
}

/** The outcome a decision counts as in the report. */
function outcomeOf(decision: Decision): PassOutcome {
  if (decision.miss !== null) {
    return 'missed';
  }
  return decision.firedAt === null ? 'passed' : 'fired';
}
