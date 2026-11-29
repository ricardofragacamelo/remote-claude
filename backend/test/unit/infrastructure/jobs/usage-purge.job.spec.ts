import { describe, expect, it, vi } from 'vitest';

import type { PurgeUsageUseCase } from '@application/usage';
import type { AppConfig } from '@infra/config/environment';
import {
  USAGE_PURGE_FIRST_RUN_DELAY_MS,
  USAGE_PURGE_INTERVAL_MS,
  UsagePurgeJob,
} from '@infra/jobs/usage-purge.job';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

const RETENTION_DAYS = 90;

/** A job over a purge that answers [answer], with a scheduler the test fires by hand. */
function aJob(answer: () => Promise<number>) {
  const execute = vi.fn(answer);
  const purge = { execute } as unknown as PurgeUsageUseCase;
  const config = { usage: { retentionDays: RETENTION_DAYS } } as unknown as AppConfig;
  const scheduler = new ManualScheduler();
  const log = new RecordingLogger();

  return { job: new UsagePurgeJob(purge, scheduler, log.logger, config), execute, scheduler, log };
}

describe('UsagePurgeJob — plan 16, B-12', () => {
  it('purges past the configured retention and logs how many turns went', async () => {
    const { job, execute, log } = aJob(() => Promise.resolve(12));

    await expect(job.purgeNow()).resolves.toBe(12);

    expect(execute).toHaveBeenCalledWith(RETENTION_DAYS);
    expect(log.withOp('usage.purge')[0]).toMatchObject({
      level: 'info',
      removed: 12,
      retentionDays: RETENTION_DAYS,
      msg: 'usage past its retention was purged',
    });
  });

  it('logs a quiet pass too — S-62', async () => {
    const { job, log } = aJob(() => Promise.resolve(0));

    await expect(job.purgeNow()).resolves.toBe(0);

    expect(log.withOp('usage.purge')[0]).toMatchObject({
      level: 'info',
      removed: 0,
      msg: 'no usage past its retention',
    });
  });

  it('logs a failure and never rejects, so the next pass still runs', async () => {
    const { job, log } = aJob(() => Promise.reject(new Error('the database is gone')));

    await expect(job.purgeNow()).resolves.toBe(0);

    expect(log.withOp('usage.purge')[0]).toMatchObject({ level: 'error' });
  });

  it('runs two minutes after boot and then once an hour', async () => {
    const { job, execute, scheduler } = aJob(() => Promise.resolve(0));

    job.onApplicationBootstrap();
    scheduler.fire();
    for (let turn = 0; turn < 20; turn += 1) {
      await Promise.resolve();
    }

    expect(execute).toHaveBeenCalledTimes(1);
    expect(scheduler.delays).toEqual([USAGE_PURGE_FIRST_RUN_DELAY_MS, USAGE_PURGE_INTERVAL_MS]);
    expect(USAGE_PURGE_FIRST_RUN_DELAY_MS).toBe(120_000);
    expect(USAGE_PURGE_INTERVAL_MS).toBe(3_600_000);
    job.onModuleDestroy();
  });
});
