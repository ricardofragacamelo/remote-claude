import { gzipSync } from 'node:zlib';

import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  NewRun,
  RunListQuery,
  RunPage,
  RunTransition,
  RunWait,
  StoredRun,
  StoredRunHead,
  TriggerKey,
  WorkflowRunRepository,
} from '@application/workflow';
import { WorkflowWorkspaceBusyError } from '@domain/workflow';
import type { RunStatus, WaitKind } from '@domain/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import {
  workflowRemediations,
  workflowRunDecisions,
  workflowRunItems,
  workflowRunLogs,
  workflowRunSteps,
  workflowRuns,
  workflowTriggerKeys,
  workflowWaits,
} from '@infra/database/schema';
import { runLogged } from '../query-logging';
import {
  assembleRun,
  isUniqueViolation,
  itemRow,
  stepRow,
  toHead,
  violatedIndex,
} from './run-rows';
import type { Transaction } from './run-rows';

/** The states of a run still in the engine's hands. */
const ACTIVE: readonly RunStatus[] = ['queued', 'running', 'waiting', 'paused', 'interrupted'];

/** The states of a run that started and has not ended — what a queue waits on. */
const STARTED: readonly RunStatus[] = ['running', 'waiting', 'paused', 'interrupted'];

/**
 * Only the runs that ran here: the engine, its admission and the boot never see an imported one —
 * by the query, not by each caller (plan 33, B-16).
 */
const NATIVE = eq(workflowRuns.origin, 'native');

/** The index that keeps one run of work in a folder (migration 0052). */
const WORK_FOLDER_BUSY = 'workflow_runs_work_folder_busy';

/** The fields of the head a transition may change that are written as they come. */
const HEAD_FIELDS = [
  'status',
  // A run of plan 34 moves to a new version (`editAndResume`) and keeps guidance for the next batch.
  'versionId',
  'version',
  'nextGuidance',
  'git',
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

  async create(run: NewRun, key: TriggerKey | null): Promise<'created' | 'duplicate' | 'busy'> {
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
      if (violatedIndex(error) === WORK_FOLDER_BUSY) {
        return 'busy';
      }
      if (isUniqueViolation(error)) {
        return 'duplicate';
      }
      throw error;
    }
  }

  async runOfKey(key: TriggerKey): Promise<string | null> {
    const [row] = await runLogged(
      this.context.logger,
      'workflowRun.ofKey',
      this.context.db
        .select({ runId: workflowTriggerKeys.runId })
        .from(workflowTriggerKeys)
        .where(
          and(
            eq(workflowTriggerKeys.workflowId, key.workflowId),
            eq(workflowTriggerKeys.eventId, key.eventId),
          ),
        ),
    );
    return row?.runId ?? null;
  }

  async holderOf(folder: string): Promise<string | null> {
    const where = and(eq(workflowRuns.workFolder, folder), isNull(workflowRuns.finishedAt));
    const [row] = await runLogged(
      this.context.logger,
      'workflowRun.holder',
      this.context.db.select({ holder: workflowRuns.id }).from(workflowRuns).where(where).limit(1),
    );
    return row?.holder ?? null;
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
        return row === undefined ? null : assembleRun(this.context.logger, tx, row);
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
  }

  async transition(
    runId: string,
    rowVersion: number,
    change: RunTransition,
  ): Promise<StoredRun | null> {
    try {
      return await this.transitionNow(runId, rowVersion, change);
    } catch (error) {
      // A failed run taken up again while another run holds its folder now (S-117).
      if (violatedIndex(error) === WORK_FOLDER_BUSY) {
        const [row] = await this.context.db
          .select({ folder: workflowRuns.workFolder })
          .from(workflowRuns)
          .where(eq(workflowRuns.id, runId));
        const folder = row?.folder ?? '';
        throw new WorkflowWorkspaceBusyError(folder, await this.holderOf(folder));
      }
      throw error;
    }
  }

  private transitionNow(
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
      return assembleRun(this.context.logger, tx, row);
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
    if (query.origin !== undefined) {
      conditions.push(eq(workflowRuns.origin, query.origin));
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
      and(eq(workflowRuns.workflowId, workflowId), NATIVE, gte(workflowRuns.createdAt, since)),
    );
  }

  activeCount(workflowId: string): Promise<number> {
    return this.count(
      'workflowRun.activeCount',
      and(
        eq(workflowRuns.workflowId, workflowId),
        NATIVE,
        inArray(workflowRuns.status, [...ACTIVE]),
      ),
    );
  }

  async recentCosts(
    workflowId: string,
    limit: number,
  ): Promise<readonly { readonly cost: string; readonly batches: number }[]> {
    const finished = await runLogged(
      this.context.logger,
      'workflowRun.recentCosts',
      this.context.db
        .select({ id: workflowRuns.id, cost: workflowRuns.costAmount })
        .from(workflowRuns)
        .where(
          and(eq(workflowRuns.workflowId, workflowId), NATIVE, isNotNull(workflowRuns.finishedAt)),
        )
        .orderBy(desc(workflowRuns.createdAt))
        .limit(limit),
    );
    if (finished.length === 0) {
      return [];
    }
    const counted = await runLogged(
      this.context.logger,
      'workflowRun.recentBatches',
      this.context.db
        .select({ runId: workflowRunItems.runId, batches: count() })
        .from(workflowRunItems)
        .where(
          inArray(
            workflowRunItems.runId,
            finished.map((row) => row.id),
          ),
        )
        .groupBy(workflowRunItems.runId),
    );
    const batches = new Map(counted.map((row) => [row.runId, row.batches]));
    return finished.map((row) => ({ cost: row.cost, batches: batches.get(row.id) ?? 0 }));
  }

  startedCount(workflowId: string): Promise<number> {
    return this.count(
      'workflowRun.startedCount',
      and(
        eq(workflowRuns.workflowId, workflowId),
        NATIVE,
        inArray(workflowRuns.status, [...STARTED]),
      ),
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
        .where(
          and(eq(workflowRuns.workflowId, workflowId), NATIVE, eq(workflowRuns.status, 'queued')),
        )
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
        .where(and(NATIVE, inArray(workflowRuns.status, [...ACTIVE])))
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
        .where(and(eq(workflowWaits.kind, kind), NATIVE, eq(workflowRuns.status, 'waiting')))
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
    for (const item of change.items ?? []) {
      const row = itemRow(runId, item);
      await runLogged(
        this.context.logger,
        'workflowRun.item.upsert',
        tx
          .insert(workflowRunItems)
          .values(row)
          .onConflictDoUpdate({
            target: [workflowRunItems.runId, workflowRunItems.loopSeq, workflowRunItems.index],
            set: row,
          }),
      );
    }
    for (const log of change.logs ?? []) {
      // Compressed, as the logs of an imported run are (plan 33): a retry of the same visit writes again.
      const row = {
        runId,
        name: log.name,
        content: gzipSync(log.bytes),
        originalSize: log.size,
        truncated: log.truncated,
      };
      await runLogged(
        this.context.logger,
        'workflowRun.log.upsert',
        tx
          .insert(workflowRunLogs)
          .values(row)
          .onConflictDoUpdate({ target: [workflowRunLogs.runId, workflowRunLogs.name], set: row }),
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
}
