import type { Clock } from '@domain/shared';
import { viewOf } from './decision-view';
import type { DecisionEvents } from './ports/decision-events.port';
import type { DecisionRepository } from './ports/decision.repository';

/** How many decisions one pass of a job takes on; the next pass takes the rest. */
export const DECISION_JOB_BATCH = 100;

/** How long a closed decision is kept (D-12): thirty days, in hours, like the notifications. */
export const DECISION_RETENTION_HOURS = 720;

/**
 * The deadline (B-11, D-09): every open decision past it, answered with the recommendations or left
 * `expired` — including those that expired while the backend was down. Written behind the same
 * `status = 'open'` as a person's answer: whoever gets there first wins (S-67).
 *
 * @returns how many this pass closed
 */
export class ExpireDecisionsUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly events: DecisionEvents,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    let closed = 0;

    for (const decision of await this.decisions.dueAt(now, DECISION_JOB_BATCH)) {
      const settled = await this.decisions.settle(decision.expire(now));
      if (!settled.won) {
        continue;
      }

      const view = viewOf(settled.decision);
      if (view.status === 'answered') {
        this.events.answered(view);
      } else {
        this.events.superseded(view);
      }
      closed += 1;
    }

    return closed;
  }
}

/**
 * The reminders (B-11, D-10): at each step of `RC_DECISION_REMINDERS` after it opened, a decision that
 * still waits, blocks something and nobody has seen gets one reminder. A step passed while the backend
 * was down is not sent late on top of the next: the reminder that goes is the latest one due. The step
 * is recorded before the push — a job that runs twice sends one (S-64).
 *
 * @returns how many reminders this pass sent
 */
export class RemindDecisionsUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly events: DecisionEvents,
    private readonly clock: Clock,
    /** The steps, in milliseconds after opening, ascending. */
    private readonly steps: readonly number[],
  ) {}

  async execute(): Promise<number> {
    if (this.steps.length === 0) {
      return 0;
    }

    const now = this.clock.now().getTime();
    let sent = 0;

    for (const decision of await this.decisions.remindable(this.steps.length, DECISION_JOB_BATCH)) {
      const state = decision.snapshot();
      const age = now - state.createdAt.getTime();
      const due = this.steps.filter((step) => step <= age).length;

      if (due <= state.remindersSent) {
        continue;
      }
      if (await this.decisions.recordReminder(state.id, state.remindersSent, due)) {
        this.events.reminded(viewOf(decision), due);
        sent += 1;
      }
    }

    return sent;
  }
}

/**
 * The retention (B-11, D-12): thirty days after closing; one of an execution leaves with the execution
 * (plan 33). An open one never leaves.
 */
export class PurgeDecisionsUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly clock: Clock,
  ) {}

  execute(): Promise<number> {
    const cutoff = new Date(this.clock.now().getTime() - DECISION_RETENTION_HOURS * 3_600_000);

    return this.decisions.purgeClosedBefore(cutoff);
  }
}
