import { beforeEach, describe, expect, it } from 'vitest';

import type { Scheduler } from '@application/shared';
import { JOB_RECHECK_MS, PeriodicJob } from '@infra/jobs/periodic-job';
import type { JobCadence } from '@infra/jobs/periodic-job';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';

/** A job whose cadence the test changes, as the settings screen changes a reaper's (ADR-033). */
class SteerableJob extends PeriodicJob {
  current: JobCadence | null;
  runs = 0;

  constructor(
    scheduler: Scheduler,
    cadence: JobCadence | null,
    protected override readonly followsConfiguration: boolean,
  ) {
    super(scheduler);
    this.current = cadence;
  }

  protected cadence(): JobCadence | null {
    return this.current;
  }

  protected run(): Promise<void> {
    this.runs += 1;
    return Promise.resolve();
  }
}

/** Lets the pass that just fired finish and re-arm. */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('a job on a cadence that may change in execution — ADR-033', () => {
  let scheduler: ManualScheduler;

  beforeEach(() => {
    scheduler = new ManualScheduler();
  });

  it('arms its first pass at the first delay, and the next at the interval', async () => {
    const job = new SteerableJob(scheduler, { firstDelayMs: 10, intervalMs: 100 }, false);
    job.onApplicationBootstrap();

    scheduler.fire();
    await settle();

    expect(job.runs).toBe(1);
    expect(scheduler.delays).toEqual([10, 100]);
  });

  it('reads the cadence again every time it arms — S-69, S-72', async () => {
    const job = new SteerableJob(scheduler, { firstDelayMs: 10, intervalMs: 100 }, true);
    job.onApplicationBootstrap();

    job.current = { firstDelayMs: 10, intervalMs: 40 };
    scheduler.fire();
    await settle();

    expect(scheduler.delays).toEqual([10, 40]);
  });

  it('switched off at boot and not following its configuration, never arms', () => {
    const job = new SteerableJob(scheduler, null, false);
    job.onApplicationBootstrap();

    expect(scheduler.armed).toBe(0);
  });

  it('switched off at boot but following its configuration, looks again and starts once switched on — S-69', async () => {
    const job = new SteerableJob(scheduler, null, true);
    job.onApplicationBootstrap();

    expect(scheduler.delays).toEqual([JOB_RECHECK_MS]);

    scheduler.fire();
    await settle();

    expect(job.runs).toBe(0);
    expect(scheduler.delays).toEqual([JOB_RECHECK_MS, JOB_RECHECK_MS]);

    job.current = { firstDelayMs: 5, intervalMs: 50 };
    scheduler.fire();
    await settle();

    expect(job.runs).toBe(1);
    expect(scheduler.delays).toEqual([JOB_RECHECK_MS, JOB_RECHECK_MS, 50]);
  });

  it('switched off between two passes, skips the pass and keeps looking — S-69', async () => {
    const job = new SteerableJob(scheduler, { firstDelayMs: 10, intervalMs: 100 }, true);
    job.onApplicationBootstrap();

    job.current = null;
    scheduler.fire();
    await settle();

    expect(job.runs).toBe(0);
    expect(scheduler.delays).toEqual([10, JOB_RECHECK_MS]);
  });

  it('switched off after a pass and not following its configuration, stops', async () => {
    const job = new SteerableJob(scheduler, { firstDelayMs: 10, intervalMs: 100 }, false);
    job.onApplicationBootstrap();

    job.current = null;
    scheduler.fire();
    await settle();

    expect(job.runs).toBe(0);
    expect(scheduler.armed).toBe(0);
  });

  it('switched off during a pass, after it ran, keeps looking when it follows its configuration', async () => {
    const job = new SteerableJob(scheduler, { firstDelayMs: 10, intervalMs: 100 }, true);
    const run = job['run'].bind(job);
    job['run'] = async () => {
      await run();
      job.current = null;
    };
    job.onApplicationBootstrap();

    scheduler.fire();
    await settle();

    expect(job.runs).toBe(1);
    expect(scheduler.delays).toEqual([10, JOB_RECHECK_MS]);
  });

  it('arms nothing more once the application is going down', async () => {
    const job = new SteerableJob(scheduler, { firstDelayMs: 10, intervalMs: 100 }, true);
    job.onApplicationBootstrap();

    job.onModuleDestroy();
    scheduler.fire();
    await settle();

    expect(scheduler.armed).toBe(0);
  });
});
