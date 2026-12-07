import type { WaitKind } from '@domain/workflow';
import type { StoredRunHead, WorkflowRunRepository } from './ports/workflow-run.repository';
import { stepAtPosition } from './run-executor';
import type { WorkflowRunExecutor } from './run-executor';

/** The waits that outlive the process: nothing of them was in it (S-107). */
const DURABLE_WAITS: readonly WaitKind[] = ['decision', 'time', 'capacity', 'run', 'condition'];

/** What the recovery did with each run it found. */
export interface RecoveryReport {
  readonly resumed: number;
  readonly waiting: number;
  readonly interrupted: number;
}

/**
 * The runs the backend had in its hands when it stopped (plan 32, B-22):
 *
 * - `queued` ones are taken from the start — nothing of them had run;
 * - those waiting for a decision, a time, a slot or a child run **go on waiting**, their deadlines
 *   armed again with what was left of them (S-107);
 * - those whose session died with the process — a step `running`, or waiting for a turn or a close —
 *   become `interrupted`, with the error `interrupted` open and its remediations (S-108). Nothing
 *   resumes by itself (D-21);
 * - paused and already interrupted ones stay as they are.
 *
 * Twice in a row is once: an interrupted run is not interrupted again (S-110).
 */
export class WorkflowBootRecovery {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly executor: WorkflowRunExecutor,
  ) {}

  async recover(): Promise<RecoveryReport> {
    const report = { resumed: 0, waiting: 0, interrupted: 0 };
    for (const head of await this.runs.activeRuns()) {
      const outcome = await this.executor.exclusive(head.id, () => this.recoverOne(head));
      if (outcome !== null) {
        report[outcome] += 1;
      }
    }
    return report;
  }

  private async recoverOne(head: StoredRunHead): Promise<keyof RecoveryReport | null> {
    if (head.status === 'queued') {
      this.executor.kick(head.id);
      return 'resumed';
    }
    const loaded =
      head.status === 'running' || head.status === 'waiting'
        ? await this.executor.loaded(head.id)
        : null;
    if (loaded === null) {
      return null;
    }
    const { run, definition } = loaded;
    if (run.status === 'waiting' && run.wait !== null && DURABLE_WAITS.includes(run.wait.kind)) {
      this.executor.armRunDeadline(run);
      const at = stepAtPosition(loaded);
      if (at !== null) {
        this.executor.armStepDeadline(run, at.step, at.entry);
      }
      return 'waiting';
    }
    await this.executor.haltCurrent(run, definition, 'interrupted', { kind: 'interrupted' });
    return 'interrupted';
  }
}
