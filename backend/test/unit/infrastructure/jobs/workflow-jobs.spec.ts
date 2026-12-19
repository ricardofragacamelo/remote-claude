import { describe, expect, it } from 'vitest';

import {
  WorkflowRunsBoot,
  WorkflowTriggerSweepJob,
  WorkflowTriggersBoot,
} from '@infra/jobs/workflow-jobs';
import type {
  FolderTriggers,
  HeldTriggers,
  ScheduleFiring,
  ScheduleTriggers,
  TriggerIndex,
  WorkflowBootRecovery,
} from '@application/workflow';
import { WorkflowScheduleJob } from '@infra/jobs/workflow-schedule.job';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../support/fakes/recording-logger';
import { ManualScheduler } from '../../../support/workflow/trigger-harness';

describe('the housekeeping and the boot of the triggers — plan 32, B-18, B-48', () => {
  it('drops the expired held triggers and watches again the lost folders, every minute', async () => {
    const calls: string[] = [];
    const scheduler = new ManualScheduler();
    const job = new WorkflowTriggerSweepJob(
      { sweep: () => (calls.push('sweep'), Promise.resolve(2)) } as unknown as HeldTriggers,
      { rearm: () => (calls.push('rearm'), 1) } as unknown as FolderTriggers,
      scheduler,
      new RecordingLogger().logger,
    );
    job.onApplicationBootstrap();
    scheduler.advance(60_000);
    await new Promise((resolve) => setImmediate(resolve));

    expect(calls).toEqual(['sweep', 'rearm']);
    job.onModuleDestroy();
  });

  it('reads the index before it watches the folders', async () => {
    const calls: string[] = [];
    const boot = new WorkflowTriggersBoot(
      { load: () => (calls.push('load'), Promise.resolve()) } as unknown as TriggerIndex,
      { startAll: () => calls.push('startAll') } as unknown as FolderTriggers,
    );
    await boot.onApplicationBootstrap();

    expect(calls).toEqual(['load', 'startAll']);
  });

  it('sets the schedules right after the index, then lets their job begin — plan 37, B-12', async () => {
    const calls: string[] = [];
    const boot = new WorkflowTriggersBoot(
      { load: () => (calls.push('load'), Promise.resolve()) } as unknown as TriggerIndex,
      { startAll: () => calls.push('folders') } as unknown as FolderTriggers,
      {
        triggers: {
          startAll: () => (calls.push('schedules'), Promise.resolve()),
        } as unknown as ScheduleTriggers,
        firing: {
          begin: (at: Date) => calls.push(`begin ${at.toISOString()}`),
        } as unknown as ScheduleFiring,
        clock: new FixedClock(new Date('2026-12-18T12:00:00.000Z')),
      },
    );
    await boot.onApplicationBootstrap();

    expect(calls).toEqual(['load', 'folders', 'schedules', 'begin 2026-12-18T12:00:00.000Z']);
  });
});

describe('the job of the schedules — plan 37, B-13', () => {
  const EMPTY = { fired: 0, missed: 0, passed: 0, raced: 0, ended: 0 };

  it('passes at the cadence it reads at each re-arm — a change on the screen, no restart (D-27)', async () => {
    const passes: number[] = [];
    const scheduler = new ManualScheduler();
    const settings = { scheduleTickMs: 30_000 };
    const job = new WorkflowScheduleJob(
      {
        pass: () => (passes.push(scheduler.now), Promise.resolve(EMPTY)),
      } as unknown as ScheduleFiring,
      scheduler,
      new RecordingLogger().logger,
      settings,
    );
    job.onApplicationBootstrap();
    scheduler.advance(30_000);
    await new Promise((resolve) => setImmediate(resolve));
    settings.scheduleTickMs = 5_000;
    scheduler.advance(30_000);
    await new Promise((resolve) => setImmediate(resolve));
    scheduler.advance(5_000);
    await new Promise((resolve) => setImmediate(resolve));

    expect(passes).toEqual([30_000, 60_000, 65_000]);
    job.onModuleDestroy();
  });

  it('logs a pass that handled something at info, a quiet one at debug', async () => {
    const log = new RecordingLogger();
    const reports = [{ ...EMPTY, fired: 1, missed: 2 }, EMPTY];
    const job = new WorkflowScheduleJob(
      { pass: () => Promise.resolve(reports.shift()) } as unknown as ScheduleFiring,
      new ManualScheduler(),
      log.logger,
      { scheduleTickMs: 30_000 },
    );
    await job.passNow();
    await job.passNow();

    expect(log.withOp('workflow.schedule').map((line) => [line.level, line['fired']])).toEqual([
      ['info', 1],
      ['debug', undefined],
    ]);
  });

  it('logs a pass that failed, and the next one runs as usual — S-90', async () => {
    const log = new RecordingLogger();
    const outcomes = [
      () => Promise.reject(new Error('database gone')),
      () => Promise.resolve(EMPTY),
    ];
    const job = new WorkflowScheduleJob(
      { pass: () => outcomes.shift()?.() } as unknown as ScheduleFiring,
      new ManualScheduler(),
      log.logger,
      { scheduleTickMs: 30_000 },
    );
    await job.passNow();
    await job.passNow();

    expect(log.withOp('workflow.schedule').map((line) => line.level)).toEqual(['error', 'debug']);
  });
});

describe('the runs come back with the backend — plan 32, B-22', () => {
  it('recovers them at the boot, and says what it did', async () => {
    const log = new RecordingLogger();
    const boot = new WorkflowRunsBoot(
      {
        recover: () => Promise.resolve({ resumed: 1, waiting: 2, interrupted: 3 }),
      } as unknown as WorkflowBootRecovery,
      log.logger,
    );
    await boot.onApplicationBootstrap();

    expect(log.withOp('workflow.recovery')[0]).toMatchObject({
      resumed: 1,
      waiting: 2,
      interrupted: 3,
    });
  });
});
