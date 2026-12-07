import type { OnApplicationBootstrap } from '@nestjs/common';

import type { FolderTriggers, HeldTriggers, TriggerIndex } from '@application/workflow';
import type { Scheduler } from '@application/shared';
import type { Logger } from '@shared/logging/logger';
import { SweepJob } from './sweep-job';

/** How often the queue of the switch and the lost folders are looked at: a minute. */
export const WORKFLOW_SWEEP_INTERVAL_MS = 60_000;

/**
 * The housekeeping of the triggers (plan 32, B-18, B-48): held triggers past their time go (S-255),
 * and a watched folder that went away is watched again once it is back (S-247).
 */
export class WorkflowTriggerSweepJob extends SweepJob {
  constructor(
    private readonly held: HeldTriggers,
    private readonly folders: FolderTriggers,
    scheduler: Scheduler,
    logger: Logger,
    intervalMs: number = WORKFLOW_SWEEP_INTERVAL_MS,
  ) {
    super(scheduler, logger, intervalMs, {
      op: 'workflow.sweep',
      module: 'workflow',
      removed: 'held triggers expired, or folders watched again',
      failed: 'the sweep of the workflow triggers failed',
    });
  }

  protected async removeDue(): Promise<number> {
    return (await this.held.sweep()) + this.folders.rearm();
  }
}

/**
 * The triggers come up with the backend (plan 32, B-17, B-48): the index of the workflows that are
 * on is read from the database, then their folders are watched.
 */
export class WorkflowTriggersBoot implements OnApplicationBootstrap {
  constructor(
    private readonly index: TriggerIndex,
    private readonly folders: FolderTriggers,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.index.load();
    this.folders.startAll();
  }
}
