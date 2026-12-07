import type {
  NewRun,
  RunListQuery,
  RunPage,
  RunTransition,
  StoredRun,
  TriggerKey,
  WorkflowRunRepository,
} from '@application/workflow';
import { isRunActive } from '@domain/workflow';

/** The runs in memory — the admission's tests, without a database. */
export class InMemoryWorkflowRunRepository implements WorkflowRunRepository {
  readonly runs = new Map<string, StoredRun>();
  private readonly keys = new Set<string>();

  create(run: NewRun, key: TriggerKey | null): Promise<'created' | 'duplicate'> {
    const id = key === null ? null : `${key.workflowId}|${key.eventId}`;
    if (this.runs.has(run.id) || (id !== null && this.keys.has(id))) {
      return Promise.resolve('duplicate');
    }
    if (id !== null) {
      this.keys.add(id);
    }
    this.runs.set(run.id, {
      ...run,
      origin: 'native',
      status: 'queued',
      position: null,
      costAmount: '0',
      sessions: 0,
      summary: null,
      startedAt: null,
      finishedAt: null,
      rowVersion: 1,
      steps: [],
      remediations: [],
      decisions: [],
      wait: null,
    });
    return Promise.resolve('created');
  }

  read(runId: string, userId: string | null): Promise<StoredRun | null> {
    const run = this.runs.get(runId);
    return Promise.resolve(
      run === undefined || (userId !== null && run.userId !== userId) ? null : run,
    );
  }

  transition(runId: string, rowVersion: number, change: RunTransition): Promise<StoredRun | null> {
    const run = this.runs.get(runId);
    if (run === undefined || run.rowVersion !== rowVersion) {
      return Promise.resolve(null);
    }
    const next: StoredRun = {
      ...run,
      ...(change.status === undefined ? {} : { status: change.status }),
      rowVersion: rowVersion + 1,
    };
    this.runs.set(runId, next);
    return Promise.resolve(next);
  }

  list(query: RunListQuery): Promise<RunPage> {
    return Promise.resolve({
      items: [...this.runs.values()]
        .filter((run) => run.userId === query.userId)
        .slice(0, query.limit),
      nextCursor: null,
    });
  }

  countCreatedSince(workflowId: string, since: Date): Promise<number> {
    return Promise.resolve(
      [...this.runs.values()].filter(
        (run) => run.workflowId === workflowId && run.createdAt >= since,
      ).length,
    );
  }

  activeCount(workflowId: string): Promise<number> {
    return Promise.resolve(
      [...this.runs.values()].filter(
        (run) => run.workflowId === workflowId && isRunActive(run.status),
      ).length,
    );
  }

  /** Moves a run to [status] — what the executor of F4 does, for a test that needs a run finished. */
  settle(runId: string, status: StoredRun['status']): void {
    const run = this.runs.get(runId);
    if (run !== undefined) {
      this.runs.set(runId, { ...run, status });
    }
  }
}
