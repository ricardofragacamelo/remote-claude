import type { RunRetentionSweep } from '@application/workflow';
import type { Scheduler } from '@application/shared';
import type { Logger } from '@shared/logging/logger';
import { SweepJob } from './sweep-job';

/** How often the runs past their `runs.keep` are removed: hourly — housekeeping, as the other retentions. */
export const WORKFLOW_RUN_RETENTION_INTERVAL_MS = 3_600_000;

/**
 * The retention of the runs of the workflows (plan 33, B-11): each pass removes, one transaction per
 * run, those past the `runs.keep` of their group; a run that could not be removed is logged and left
 * for the next pass (S-53). What was removed — ids and counts, never a content — goes to `debug`.
 */
export class WorkflowRunRetentionJob extends SweepJob {
  constructor(
    private readonly retention: RunRetentionSweep,
    scheduler: Scheduler,
    private readonly log: Logger,
    intervalMs: number = WORKFLOW_RUN_RETENTION_INTERVAL_MS,
  ) {
    super(scheduler, log, intervalMs, {
      op: 'workflow.retention',
      module: 'workflow',
      removed: 'runs past their retention removed',
      failed: 'the retention of the runs failed',
    });
  }

  protected async removeDue(): Promise<number> {
    const startedAt = Date.now();
    const pass = await this.retention.sweep();
    for (const failure of pass.failed) {
      this.log.warn(
        {
          op: 'workflow.retention',
          layer: 'infrastructure',
          runId: failure.runId,
          err: failure.error,
        },
        'a run past its retention could not be removed',
      );
    }
    this.log.debug(
      {
        op: 'workflow.retention',
        layer: 'infrastructure',
        removed: pass.removed.length,
        failed: pass.failed.length,
        ids: pass.removed.slice(0, 50),
        durationMs: Date.now() - startedAt,
      },
      'the retention of the runs ran',
    );
    return pass.removed.length;
  }
}
