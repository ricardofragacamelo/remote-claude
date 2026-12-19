import type {
  NewSchedule,
  ScheduleMove,
  StoredSchedule,
  WorkflowSchedules,
} from '@application/workflow';

/**
 * `workflow_schedules` over memory (plan 37, B-12): the same conditional move as the adapter — on
 * the `next_fire_at` and the `version` a pass read.
 */
export class InMemoryWorkflowSchedules implements WorkflowSchedules {
  readonly rows = new Map<string, StoredSchedule>();
  /** Every row written by an activation, in order. */
  readonly puts: NewSchedule[] = [];

  find(workflowId: string): Promise<StoredSchedule | null> {
    return Promise.resolve(this.rows.get(workflowId) ?? null);
  }

  ofUser(userId: string): Promise<readonly StoredSchedule[]> {
    return Promise.resolve([...this.rows.values()].filter((row) => row.userId === userId));
  }

  all(): Promise<readonly StoredSchedule[]> {
    return Promise.resolve([...this.rows.values()]);
  }

  due(now: Date): Promise<readonly StoredSchedule[]> {
    return Promise.resolve([...this.rows.values()].filter((row) => row.nextFireAt <= now));
  }

  put(schedule: NewSchedule): Promise<StoredSchedule> {
    this.puts.push(schedule);
    const { evaluatedAt, ...written } = schedule;
    const row: StoredSchedule = {
      ...written,
      lastFiredAt: null,
      lastEvaluatedAt: evaluatedAt,
      missed: [],
    };
    this.rows.set(schedule.workflowId, row);
    return Promise.resolve(row);
  }

  remove(workflowId: string): Promise<boolean> {
    return Promise.resolve(this.rows.delete(workflowId));
  }

  move(
    expected: Pick<StoredSchedule, 'workflowId' | 'nextFireAt' | 'version'>,
    move: ScheduleMove,
  ): Promise<StoredSchedule | null> {
    const row = this.rows.get(expected.workflowId);
    if (
      row === undefined ||
      row.nextFireAt.getTime() !== expected.nextFireAt.getTime() ||
      row.version !== expected.version
    ) {
      return Promise.resolve(null);
    }
    const moved: StoredSchedule = {
      ...row,
      nextFireAt: move.nextFireAt,
      lastEvaluatedAt: move.evaluatedAt,
      lastFiredAt: move.firedAt ?? row.lastFiredAt,
      missed: move.missed,
    };
    this.rows.set(row.workflowId, moved);
    return Promise.resolve(moved);
  }

  looked(now: Date): Promise<number> {
    let count = 0;
    for (const [id, row] of this.rows) {
      if (row.nextFireAt > now) {
        this.rows.set(id, { ...row, lastEvaluatedAt: now });
        count += 1;
      }
    }
    return Promise.resolve(count);
  }

  /** Writes [changes] over a row — what the e2e helper does in the database (D-18). */
  patch(workflowId: string, changes: Partial<StoredSchedule>): void {
    const row = this.rows.get(workflowId);
    if (row !== undefined) {
      this.rows.set(workflowId, { ...row, ...changes });
    }
  }
}
