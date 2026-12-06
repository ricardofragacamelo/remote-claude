import { describe, expect, it, vi } from 'vitest';

import type {
  ExpireDecisionsUseCase,
  PurgeDecisionsUseCase,
  RemindDecisionsUseCase,
} from '@application/decision';
import {
  DECISION_PURGE_INTERVAL_MS,
  DECISION_TICK_MS,
  DecisionDeadlineJob,
  DecisionPurgeJob,
  DecisionReminderJob,
} from '@infra/jobs/decision-jobs';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

/** The three jobs of the box (plan 31, B-11): what each runs, how often, and what it says. */
describe('the jobs of the decision box', () => {
  it('runs the deadline and the reminders every minute, and says what they closed or sent', async () => {
    const logger = new RecordingLogger();
    const scheduler = new ManualScheduler();
    const expire = { execute: vi.fn(() => Promise.resolve(2)) };
    const remind = { execute: vi.fn(() => Promise.resolve(0)) };
    const deadline = new DecisionDeadlineJob(
      expire as unknown as ExpireDecisionsUseCase,
      scheduler,
      logger.logger,
    );
    const reminders = new DecisionReminderJob(
      remind as unknown as RemindDecisionsUseCase,
      scheduler,
      logger.logger,
    );

    deadline.onApplicationBootstrap();
    reminders.onApplicationBootstrap();
    await deadline.sweep();
    await reminders.sweep();

    expect(scheduler.delays).toEqual([DECISION_TICK_MS, DECISION_TICK_MS]);
    expect(logger.withOp('decision.deadline')).toEqual([
      expect.objectContaining({ level: 'info', removed: 2 }),
    ]);
    expect(logger.withOp('decision.reminder')).toEqual([]);
  });

  it('follows the tick it is given, and arms nothing when it is off — D-37', () => {
    const scheduler = new ManualScheduler();
    const logger = new RecordingLogger();
    const expire = { execute: vi.fn(() => Promise.resolve(0)) };
    const remind = { execute: vi.fn(() => Promise.resolve(0)) };

    new DecisionDeadlineJob(
      expire as unknown as ExpireDecisionsUseCase,
      scheduler,
      logger.logger,
      5_000,
    ).onApplicationBootstrap();
    new DecisionReminderJob(
      remind as unknown as RemindDecisionsUseCase,
      scheduler,
      logger.logger,
      null,
    ).onApplicationBootstrap();

    expect(scheduler.delays).toEqual([5_000]);
  });

  it('purges hourly, and says a failed pass at error without stopping', async () => {
    const logger = new RecordingLogger();
    const scheduler = new ManualScheduler();
    const purge = { execute: vi.fn(() => Promise.reject(new Error('database down'))) };
    const job = new DecisionPurgeJob(
      purge as unknown as PurgeDecisionsUseCase,
      scheduler,
      logger.logger,
    );

    job.onApplicationBootstrap();
    await job.sweep();

    expect(scheduler.delays).toEqual([DECISION_PURGE_INTERVAL_MS]);
    expect(logger.withOp('decision.purge')).toEqual([expect.objectContaining({ level: 'error' })]);
  });
});
