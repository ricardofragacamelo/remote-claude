import type {
  NewRun,
  RunListQuery,
  RunPage,
  RunItemRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
  StoredRunHead,
  TriggerKey,
  WorkflowRunRepository,
} from '@application/workflow';
import { isRunActive } from '@domain/workflow';
import type { WaitKind } from '@domain/workflow';

/** The runs in memory — the admission's tests, without a database. */
export class InMemoryWorkflowRunRepository implements WorkflowRunRepository {
  readonly runs = new Map<string, StoredRun>();
  /** The logs the transitions kept, by `<run>/<name>` (plan 34, B-12). */
  readonly logs = new Map<string, NonNullable<RunTransition['logs']>[number]>();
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
      items: [],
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

  /** How many transitions were written — what a test of "one executor" counts. */
  transitions = 0;

  transition(runId: string, rowVersion: number, change: RunTransition): Promise<StoredRun | null> {
    const run = this.runs.get(runId);
    if (run === undefined || run.rowVersion !== rowVersion) {
      return Promise.resolve(null);
    }
    this.transitions += 1;
    const { steps, items, logs, wait, remediation, decision, ...head } = change;
    this.keep(runId, logs ?? []);
    const next: StoredRun = {
      ...run,
      ...Object.fromEntries(Object.entries(head).filter(([, value]) => value !== undefined)),
      steps: upserted(run.steps, steps ?? []),
      items: itemsUpserted(run.items, items ?? []),
      wait: wait === undefined ? run.wait : wait,
      remediations:
        remediation === undefined ? run.remediations : [...run.remediations, remediation],
      decisions:
        decision === undefined || run.decisions.some((d) => d.decisionId === decision.decisionId)
          ? run.decisions
          : [...run.decisions, decision],
      rowVersion: rowVersion + 1,
    };
    this.runs.set(runId, next);
    return Promise.resolve(next);
  }

  /** The logs a transition kept, by run and name. */
  private keep(runId: string, logs: NonNullable<RunTransition['logs']>): void {
    for (const log of logs) {
      this.logs.set(`${runId}/${log.name}`, log);
    }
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

  startedCount(workflowId: string): Promise<number> {
    return Promise.resolve(
      [...this.runs.values()].filter(
        (run) =>
          run.workflowId === workflowId && isRunActive(run.status) && run.status !== 'queued',
      ).length,
    );
  }

  oldestQueued(workflowId: string): Promise<string | null> {
    const queued = [...this.runs.values()]
      .filter((run) => run.workflowId === workflowId && run.status === 'queued')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return Promise.resolve(queued[0]?.id ?? null);
  }

  activeRuns(): Promise<readonly StoredRunHead[]> {
    return Promise.resolve([...this.runs.values()].filter((run) => isRunActive(run.status)));
  }

  waitingFor(kind: WaitKind): Promise<readonly string[]> {
    return Promise.resolve(
      [...this.runs.values()]
        .filter((run) => run.status === 'waiting' && run.wait?.kind === kind)
        .map((run) => run.id),
    );
  }

  /** Puts [run] as it is — a test that starts from a state. */
  put(run: StoredRun): void {
    this.runs.set(run.id, run);
  }

  /** Moves a run to [status] — what the executor of F4 does, for a test that needs a run finished. */
  settle(runId: string, status: StoredRun['status']): void {
    const run = this.runs.get(runId);
    if (run !== undefined) {
      this.runs.set(runId, { ...run, status });
    }
  }
}

/** [steps] with [changed] written over them by `seq`, in order. */
function upserted(
  steps: readonly RunStepRecord[],
  changed: readonly RunStepRecord[],
): readonly RunStepRecord[] {
  const bySeq = new Map(steps.map((step) => [step.seq, step]));
  for (const step of changed) {
    bySeq.set(step.seq, step);
  }
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

/** [items] with [added] in place of the ones of the same loop entry and index, in order. */
function itemsUpserted(
  items: readonly RunItemRecord[],
  added: readonly RunItemRecord[],
): readonly RunItemRecord[] {
  const key = (item: RunItemRecord) => `${String(item.loopSeq)}:${String(item.index)}`;
  const byKey = new Map(items.map((item) => [key(item), item]));
  for (const item of added) {
    byKey.set(key(item), item);
  }
  return [...byKey.values()].sort((a, b) => a.loopSeq - b.loopSeq || a.index - b.index);
}
