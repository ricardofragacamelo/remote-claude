import type {
  ExpireDecisionsUseCase,
  PurgeDecisionsUseCase,
  RemindDecisionsUseCase,
} from '@application/decision';
import type { Scheduler } from '@application/shared';
import type { Logger } from '@shared/logging/logger';
import { SweepJob } from './sweep-job';
import type { SweepDescription } from './sweep-job';

/**
 * How often the deadlines and the reminders of the box are looked at: every minute — a deadline is a
 * promise to whoever opened the decision, and a minute late is the price of not holding a timer per
 * decision (plan 31, B-11). A deadline passed while the backend was down is applied on the first
 * pass after it comes back. `RC_DECISION_TICK_MS` changes it, or switches both jobs off (D-37).
 */
export const DECISION_TICK_MS = 60_000;

/** How often closed decisions past their thirty days are removed: hourly — housekeeping (D-12). */
export const DECISION_PURGE_INTERVAL_MS = 3_600_000;

/** What a sweep of the box runs: a use case that answers how many decisions it handled. */
interface DecisionSweep {
  execute(): Promise<number>;
}

/** A sweep of the box: one use case, on its cadence — or none, switched off (D-37). */
abstract class DecisionSweepJob extends SweepJob {
  protected constructor(
    private readonly work: DecisionSweep,
    scheduler: Scheduler,
    logger: Logger,
    intervalMs: number | null,
    description: SweepDescription,
  ) {
    super(scheduler, logger, intervalMs, description);
  }

  protected removeDue(): Promise<number> {
    return this.work.execute();
  }
}

/** The deadline of the decisions (D-09): answered with the recommendations, or `expired`. */
export class DecisionDeadlineJob extends DecisionSweepJob {
  constructor(
    expire: ExpireDecisionsUseCase,
    scheduler: Scheduler,
    logger: Logger,
    intervalMs: number | null = DECISION_TICK_MS,
  ) {
    super(expire, scheduler, logger, intervalMs, {
      op: 'decision.deadline',
      module: 'decision',
      removed: 'decisions closed by their deadline',
      failed: 'the deadlines of the decisions could not be applied',
    });
  }
}

/** The reminders of the decisions that wait, block something and nobody has seen (D-10). */
export class DecisionReminderJob extends DecisionSweepJob {
  constructor(
    remind: RemindDecisionsUseCase,
    scheduler: Scheduler,
    logger: Logger,
    intervalMs: number | null = DECISION_TICK_MS,
  ) {
    super(remind, scheduler, logger, intervalMs, {
      op: 'decision.reminder',
      module: 'decision',
      removed: 'reminders of decisions sent',
      failed: 'the reminders of the decisions could not be sent',
    });
  }
}

/** The retention of the closed decisions (D-12). */
export class DecisionPurgeJob extends DecisionSweepJob {
  constructor(
    purge: PurgeDecisionsUseCase,
    scheduler: Scheduler,
    logger: Logger,
    intervalMs: number = DECISION_PURGE_INTERVAL_MS,
  ) {
    super(purge, scheduler, logger, intervalMs, {
      op: 'decision.purge',
      module: 'decision',
      removed: 'removed decisions past their retention',
      failed: 'the removal of old decisions failed',
    });
  }
}
