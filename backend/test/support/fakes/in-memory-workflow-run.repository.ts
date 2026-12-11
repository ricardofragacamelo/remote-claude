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
import { isRunActive, WorkflowWorkspaceBusyError } from '@domain/workflow';
import type { WaitKind } from '@domain/workflow';

/** The runs in memory — the admission's tests, without a database. */
export class InMemoryWorkflowRunRepository implements WorkflowRunRepository {
  readonly runs = new Map<string, StoredRun>();
  /** The logs the transitions kept, by `<run>/<name>` (plan 34, B-12). */
  readonly logs = new Map<string, NonNullable<RunTransition['logs']>[number]>();
  private readonly keys = new Map<string, string>();

  create(run: NewRun, key: TriggerKey | null): Promise<'created' | 'duplicate' | 'busy'> {
    const id = key === null ? null : `${key.workflowId}|${key.eventId}`;
    if (this.runs.has(run.id) || (id !== null && this.keys.has(id))) {
      return Promise.resolve('duplicate');
    }
    if (this.holding(run.workFolder ?? null, run.id) !== null) {
      return Promise.resolve('busy');
    }
    if (id !== null) {
      this.keys.set(id, run.id);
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

  runOfKey(key: TriggerKey): Promise<string | null> {
    return Promise.resolve(this.keys.get(`${key.workflowId}|${key.eventId}`) ?? null);
  }

  /** The run that has not finished and holds [folder] — the unique index of migration 0052. */
  holderOf(folder: string): Promise<string | null> {
    return Promise.resolve(this.holding(folder, null));
  }

  /** A run that finished taking its folder again while another run holds it (S-117). */
  private busy(run: StoredRun, change: RunTransition): WorkflowWorkspaceBusyError | null {
    const folder = run.workFolder ?? null;
    const holder = change.finishedAt === null ? this.holding(folder, run.id) : null;
    return folder === null || holder === null
      ? null
      : new WorkflowWorkspaceBusyError(folder, holder);
  }

  private holding(folder: string | null, except: string | null): string | null {
    if (folder === null) {
      return null;
    }
    const held = [...this.runs.values()].find(
      (other) => other.id !== except && other.workFolder === folder && other.finishedAt === null,
    );
    return held?.id ?? null;
  }

  transition(runId: string, rowVersion: number, change: RunTransition): Promise<StoredRun | null> {
    const run = this.runs.get(runId);
    if (run === undefined || run.rowVersion !== rowVersion) {
      return Promise.resolve(null);
    }
    const busy = this.busy(run, change);
    if (busy !== null) {
      return Promise.reject(busy);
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
      decisions: linked(run.decisions, decision),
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

  recentCosts(
    workflowId: string,
    limit: number,
  ): Promise<readonly { readonly cost: string; readonly batches: number }[]> {
    return Promise.resolve(
      [...this.runs.values()]
        .filter((run) => run.workflowId === workflowId && run.finishedAt !== null)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit)
        .map((run) => ({ cost: run.costAmount, batches: run.items.length })),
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

/** The decisions of a run with [decision] linked — once (D-27). */
function linked(
  decisions: StoredRun['decisions'],
  decision: RunTransition['decision'],
): StoredRun['decisions'] {
  return decision === undefined || decisions.some((d) => d.decisionId === decision.decisionId)
    ? decisions
    : [...decisions, decision];
}
