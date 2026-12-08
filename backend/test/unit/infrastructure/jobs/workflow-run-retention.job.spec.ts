import { describe, expect, it } from 'vitest';

import { RunRetentionSweep } from '@application/workflow';
import type { RetentionGroup, RunRetentionStore } from '@application/workflow';
import {
  WORKFLOW_RUN_RETENTION_INTERVAL_MS,
  WorkflowRunRetentionJob,
} from '@infra/jobs/workflow-run-retention.job';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

const NOW = new Date('2026-12-08T12:00:00.000Z');

/** Two old runs of a group that keeps one, the first of which refuses to go. */
function storeOf(refused: string): RunRetentionStore & { removed: string[] } {
  const at = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
  const group: RetentionGroup = {
    keep: { kind: 'count', count: 1 },
    runs: ['a', 'b', 'c'].map((id, index) => ({
      id,
      origin: 'native' as const,
      status: 'succeeded' as const,
      createdAt: at(3 - index),
      finishedAt: at(3 - index),
    })),
  };
  const removed: string[] = [];
  return {
    removed,
    groups: () => Promise.resolve([group]),
    groupOf: () => Promise.resolve(group),
    remove: (runId) =>
      runId === refused
        ? Promise.reject(new Error('locked'))
        : (removed.push(runId), Promise.resolve(true)),
  };
}

describe('the retention of the runs, as a job — plan 33, B-11', () => {
  it('removes the runs past the keep, logs the one that failed and how many went — S-53', async () => {
    const logger = new RecordingLogger();
    const store = storeOf('a');
    const job = new WorkflowRunRetentionJob(
      new RunRetentionSweep(store, new FixedClock(NOW)),
      new ManualScheduler(),
      logger.logger,
    );

    await job.sweep();

    expect(store.removed).toEqual(['b']);
    const lines = logger.withOp('workflow.retention');
    expect(
      lines.some((line) => line['runId'] === 'a' && line.msg.includes('could not be removed')),
    ).toBe(true);
    expect(lines.find((line) => line['removed'] === 1 && line['failed'] === 1)).toBeDefined();
    expect(WORKFLOW_RUN_RETENTION_INTERVAL_MS).toBe(3_600_000);
  });

  it('tells a run of the group that it leaves with the next run — S-52', async () => {
    const sweep = new RunRetentionSweep(storeOf('none'), new FixedClock(NOW));

    expect(await sweep.noticeOf('c')).toEqual({ leavesAt: null, leavesWithNextRun: true });
    expect(await sweep.noticeOf('zzz')).toBeNull();
  });
});
