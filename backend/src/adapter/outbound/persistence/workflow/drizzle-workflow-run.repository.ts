import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, lt, or } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  NewRun,
  RunDecisionLink,
  RunListQuery,
  RunPage,
  RunRemediationRecord,
  RunStepRecord,
  RunTransition,
  RunWait,
  StoredRun,
  StoredRunHead,
  TriggerKey,
  WorkflowRunRepository,
} from '@application/workflow';
import type { RunStatus, StepStatus, WaitKind } from '@domain/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import type { Database } from '@infra/database/connection';
import {
  workflowRemediations,
  workflowRunDecisions,
  workflowRunSteps,
  workflowRuns,
  workflowTriggerKeys,
  workflowWaits,
} from '@infra/database/schema';
import { runLogged } from '../query-logging';

type RunRow = typeof workflowRuns.$inferSelect;
type StepRow = typeof workflowRunSteps.$inferSelect;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type Reader = Database | Transaction;

/** The states of a run still in the engine's hands. */
const ACTIVE: readonly RunStatus[] = ['queued', 'running', 'waiting', 'paused', 'interrupted'];

/** The states of a run that started and has not ended — what a queue waits on. */
const STARTED: readonly RunStatus[] = ['running', 'waiting', 'paused', 'interrupted'];

/** The code PostgreSQL answers a broken unique constraint with. */
const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return (
    (error as { code?: unknown } | null)?.code === UNIQUE_VIOLATION ||
    cause?.code === UNIQUE_VIOLATION
  );
}

function toHead(row: RunRow): StoredRunHead {
  return {
    id: row.id,
    userId: row.userId,
    workflowId: row.workflowId,
    versionId: row.versionId,
    version: row.version,
    workflowName: row.workflowName,
    origin: row.origin as StoredRunHead['origin'],
    trigger: row.trigger,
    inputs: row.inputs,
    status: row.status as RunStatus,
    position: row.position,
    depth: row.depth,
    parentRunId: row.parentRunId,
    limits: row.limits,
    costAmount: row.costAmount,
    costUnit: row.costUnit,
    sessions: row.sessions,
    summary: row.summary,
    locale: row.locale,
    createdAt: row.createdAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    rowVersion: row.rowVersion,
  };
}

function toStep(row: StepRow): RunStepRecord {
  return {
    seq: row.seq,
    step: row.step,
    action: row.action,
    item: row.itemIndex === null ? null : { index: row.itemIndex, value: row.itemValue ?? '' },
    visit: row.visit,
    attempt: row.attempt,
    status: row.status as StepStatus,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    cost: row.costAmount,
    session:
      row.sessionId === null
        ? null
        : {
            id: row.sessionId,
            conversation: row.conversation as { engine: string; id: string } | null,
            title: row.sessionTitle,
            workspace: row.sessionWorkspace,
          },
    prompt: row.prompt,
    output: row.output,
    error: row.error,
    guidance: row.guidance,
    waitingFor: row.waitingFor as WaitKind | null,
  };
}

/** The session of a step, as its four columns. */
function sessionColumns(step: RunStepRecord) {
  const session = step.session;
  if (session === null) {
    return { sessionId: null, conversation: null, sessionTitle: null, sessionWorkspace: null };
  }
  return {
    sessionId: session.id,
    conversation: session.conversation === null ? null : { ...session.conversation },
    sessionTitle: session.title,
    sessionWorkspace: session.workspace ?? null,
  };
}

function stepRow(runId: string, step: RunStepRecord) {
  return {
    runId,
    seq: step.seq,
    step: step.step,
    action: step.action,
    itemIndex: step.item?.index ?? null,
    itemValue: step.item?.value ?? null,
    visit: step.visit,
    attempt: step.attempt,
    status: step.status,
    startedAt: step.startedAt,
    finishedAt: step.finishedAt,
    costAmount: step.cost,
    ...sessionColumns(step),
    prompt: step.prompt,
    output: step.output === null ? null : { ...step.output },
    error: step.error === null ? null : { ...step.error },
    guidance: step.guidance,
    waitingFor: step.waitingFor,
  };
}

/** The fields of the head a transition may change that are written as they come. */
const HEAD_FIELDS = [
  'status',
  'costAmount',
  'sessions',
  'summary',
  'startedAt',
  'finishedAt',
] as const;

/** The fields of the head a transition changes, as columns — and the next `row_version`. */
function headChange(
  change: RunTransition,
  rowVersion: number,
): Partial<typeof workflowRuns.$inferInsert> {
  const set: Record<string, unknown> = { rowVersion: rowVersion + 1 };
  for (const field of HEAD_FIELDS) {
    if (change[field] !== undefined) {
      set[field] = change[field];
    }
  }
  if (change.position !== undefined) {
    set['position'] = change.position === null ? null : { ...change.position };
  }
  if (change.limits !== undefined) {
    set['limits'] = { ...change.limits };
  }
  return set as Partial<typeof workflowRuns.$inferInsert>;
}

/**
 * The runs, in PostgreSQL (plan 32, B-13).
 *
 * A transition is one transaction guarded by `row_version`: the update of the head only passes when
 * the run is still at the version the caller read, and then the timeline, the wait, the remediation
 * and the link to a decision are written with it — or nothing is (S-53, S-54, S-56). The key of a
 * trigger goes in with the run it starts (S-57). The log says ids, states and counts, never a prompt
 * or an output.
 *
 * The cursor of a page is `<created_at in ms>.<id>`, opaque to the client.
 */
@Injectable()
export class DrizzleWorkflowRunRepository implements WorkflowRunRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async create(run: NewRun, key: TriggerKey | null): Promise<'created' | 'duplicate'> {
    try {
      await this.context.db.transaction(async (tx) => {
        await runLogged(
          this.context.logger,
          'workflowRun.insert',
          tx.insert(workflowRuns).values({
            ...run,
            trigger: { ...run.trigger },
            inputs: { ...run.inputs },
            limits: { ...run.limits },
            origin: 'native',
            status: 'queued',
          }),
        );
        if (key !== null) {
          await runLogged(
            this.context.logger,
            'workflowRun.triggerKey',
            tx
              .insert(workflowTriggerKeys)
              .values({ ...key, runId: run.id, createdAt: run.createdAt }),
          );
        }
      });
      return 'created';
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'duplicate';
      }
      throw error;
    }
  }

  /**
   * The whole run, in one snapshot: the head, the timeline, what was applied and what it waits for
   * are read in one repeatable-read transaction — a transition in between is seen whole or not at
   * all, never half (S-161).
   */
  async read(runId: string, userId: string | null): Promise<StoredRun | null> {
    const owner = userId === null ? undefined : eq(workflowRuns.userId, userId);
    return this.context.db.transaction(
      async (tx) => {
        const [row] = await runLogged(
          this.context.logger,
          'workflowRun.read',
          tx
            .select()
            .from(workflowRuns)
            .where(and(eq(workflowRuns.id, runId), owner)),
        );
        return row === undefined ? null : this.assemble(tx, row);
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
  }

  async transition(
    runId: string,
    rowVersion: number,
    change: RunTransition,
  ): Promise<StoredRun | null> {
    return this.context.db.transaction(async (tx) => {
      const [row] = await runLogged(
        this.context.logger,
        'workflowRun.transition',
        tx
          .update(workflowRuns)
          .set(headChange(change, rowVersion))
          .where(and(eq(workflowRuns.id, runId), eq(workflowRuns.rowVersion, rowVersion)))
          .returning(),
      );
      if (row === undefined) {
        return null;
      }
      await this.writeParts(tx, runId, change);
      return this.assemble(tx, row);
    });
  }

  async list(query: RunListQuery): Promise<RunPage> {
    const { cursor, limit } = query;
    const conditions: (SQL | undefined)[] = [eq(workflowRuns.userId, query.userId)];
    if (query.workflowId !== undefined) {
      conditions.push(eq(workflowRuns.workflowId, query.workflowId));
    }
    if (query.status !== undefined) {
      conditions.push(eq(workflowRuns.status, query.status));
    }
    const after = cursor === null ? null : /^(\d+)\.(.+)$/.exec(cursor);
    if (after !== null) {
      const at = new Date(Number(after[1]));
      conditions.push(
        or(
          lt(workflowRuns.createdAt, at),
          and(eq(workflowRuns.createdAt, at), lt(workflowRuns.id, after[2] as string)),
        ),
      );
    }

    const rows = await runLogged(
      this.context.logger,
      'workflowRun.list',
      this.context.db
        .select()
        .from(workflowRuns)
        .where(and(...conditions))
        .orderBy(desc(workflowRuns.createdAt), desc(workflowRuns.id))
        .limit(limit + 1),
    );
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(toHead),
      nextCursor:
        rows.length > limit && last !== undefined
          ? `${String(last.createdAt.getTime())}.${last.id}`
          : null,
    };
  }

  countCreatedSince(workflowId: string, since: Date): Promise<number> {
    return this.count(
      'workflowRun.countSince',
      and(eq(workflowRuns.workflowId, workflowId), gte(workflowRuns.createdAt, since)),
    );
  }

  activeCount(workflowId: string): Promise<number> {
    return this.count(
      'workflowRun.activeCount',
      and(eq(workflowRuns.workflowId, workflowId), inArray(workflowRuns.status, [...ACTIVE])),
    );
  }

  startedCount(workflowId: string): Promise<number> {
    return this.count(
      'workflowRun.startedCount',
      and(eq(workflowRuns.workflowId, workflowId), inArray(workflowRuns.status, [...STARTED])),
    );
  }

  /** How many runs [condition] picks. */
  private async count(operation: string, condition: SQL | undefined): Promise<number> {
    const [row] = await runLogged(
      this.context.logger,
      operation,
      this.context.db.select({ runs: count() }).from(workflowRuns).where(condition),
    );
    return (row as { runs: number }).runs;
  }

  async oldestQueued(workflowId: string): Promise<string | null> {
    const [row] = await runLogged(
      this.context.logger,
      'workflowRun.oldestQueued',
      this.context.db
        .select({ id: workflowRuns.id })
        .from(workflowRuns)
        .where(and(eq(workflowRuns.workflowId, workflowId), eq(workflowRuns.status, 'queued')))
        .orderBy(asc(workflowRuns.createdAt), asc(workflowRuns.id))
        .limit(1),
    );
    return row?.id ?? null;
  }

  async activeRuns(): Promise<readonly StoredRunHead[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflowRun.active',
      this.context.db
        .select()
        .from(workflowRuns)
        .where(inArray(workflowRuns.status, [...ACTIVE]))
        .orderBy(asc(workflowRuns.createdAt), asc(workflowRuns.id)),
    );
    return rows.map(toHead);
  }

  async waitingFor(kind: WaitKind): Promise<readonly string[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflowRun.waitingFor',
      this.context.db
        .select({ id: workflowWaits.runId })
        .from(workflowWaits)
        .innerJoin(workflowRuns, eq(workflowRuns.id, workflowWaits.runId))
        .where(and(eq(workflowWaits.kind, kind), eq(workflowRuns.status, 'waiting')))
        .orderBy(asc(workflowRuns.createdAt), asc(workflowRuns.id)),
    );
    return rows.map((row) => row.id);
  }

  private async writeParts(tx: Transaction, runId: string, change: RunTransition): Promise<void> {
    for (const step of change.steps ?? []) {
      const row = stepRow(runId, step);
      await runLogged(
        this.context.logger,
        'workflowRun.step.upsert',
        tx
          .insert(workflowRunSteps)
          .values(row)
          .onConflictDoUpdate({ target: [workflowRunSteps.runId, workflowRunSteps.seq], set: row }),
      );
    }
    if (change.wait !== undefined) {
      await this.writeWait(tx, runId, change.wait);
    }
    if (change.remediation !== undefined) {
      await runLogged(
        this.context.logger,
        'workflowRun.remediation.insert',
        tx.insert(workflowRemediations).values({ ...change.remediation, runId }),
      );
    }
    if (change.decision !== undefined) {
      await runLogged(
        this.context.logger,
        'workflowRun.decision.link',
        tx
          .insert(workflowRunDecisions)
          .values({ ...change.decision, runId })
          .onConflictDoNothing(),
      );
    }
  }

  private async writeWait(tx: Transaction, runId: string, wait: RunWait | null): Promise<void> {
    await runLogged(
      this.context.logger,
      'workflowRun.wait.clear',
      tx.delete(workflowWaits).where(eq(workflowWaits.runId, runId)),
    );
    if (wait !== null) {
      await runLogged(
        this.context.logger,
        'workflowRun.wait.insert',
        tx.insert(workflowWaits).values({ ...wait, runId }),
      );
    }
  }

  private async assemble(reader: Reader, row: RunRow): Promise<StoredRun> {
    const [steps, remediations, decisions, [wait]] = await Promise.all([
      runLogged(
        this.context.logger,
        'workflowRun.steps',
        reader
          .select()
          .from(workflowRunSteps)
          .where(eq(workflowRunSteps.runId, row.id))
          .orderBy(asc(workflowRunSteps.seq)),
      ),
      runLogged(
        this.context.logger,
        'workflowRun.remediations',
        reader
          .select()
          .from(workflowRemediations)
          .where(eq(workflowRemediations.runId, row.id))
          .orderBy(asc(workflowRemediations.at), asc(workflowRemediations.id)),
      ),
      runLogged(
        this.context.logger,
        'workflowRun.decisions',
        reader
          .select()
          .from(workflowRunDecisions)
          .where(eq(workflowRunDecisions.runId, row.id))
          .orderBy(asc(workflowRunDecisions.stepSeq)),
      ),
      runLogged(
        this.context.logger,
        'workflowRun.wait',
        reader.select().from(workflowWaits).where(eq(workflowWaits.runId, row.id)),
      ),
    ]);
    return {
      ...toHead(row),
      steps: steps.map(toStep),
      remediations: remediations.map((remediation): RunRemediationRecord => ({
        id: remediation.id,
        errorSeq: remediation.errorSeq,
        action: remediation.action,
        text: remediation.text,
        by: remediation.by,
        from: remediation.from,
        at: remediation.at,
        outcome: remediation.outcome as RunRemediationRecord['outcome'],
      })),
      decisions: decisions.map((decision): RunDecisionLink => ({
        decisionId: decision.decisionId,
        stepSeq: decision.stepSeq,
        step: decision.step,
        itemIndex: decision.itemIndex,
      })),
      wait:
        wait === undefined
          ? null
          : { kind: wait.kind as WaitKind, reference: wait.reference, until: wait.until },
    };
  }
}
