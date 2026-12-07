import { describe, expect, it } from 'vitest';

import {
  WorkflowRunsBoot,
  WorkflowTriggerSweepJob,
  WorkflowTriggersBoot,
} from '@infra/jobs/workflow-jobs';
import type {
  FolderTriggers,
  HeldTriggers,
  TriggerIndex,
  WorkflowBootRecovery,
} from '@application/workflow';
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
