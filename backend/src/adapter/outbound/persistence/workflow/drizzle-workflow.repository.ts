import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  ActivationPeriod,
  ActivationRecord,
  ActiveWorkflow,
  HeldTrigger,
  LocatedIssue,
  NewVersion,
  RemovalOutcome,
  SaveOutcome,
  StoredVersion,
  StoredWorkflow,
  VersionOrigin,
  WorkflowListing,
  WorkflowRepository,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import type { Database } from '@infra/database/connection';
import {
  workflowActivations,
  workflowHeldTriggers,
  workflowRuns,
  workflowSettings,
  workflowVersions,
  workflows,
} from '@infra/database/schema';
import { runLogged } from '../query-logging';

type VersionRow = typeof workflowVersions.$inferSelect;
type WorkflowRow = typeof workflows.$inferSelect;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type Reader = Database | Transaction;

function toVersion(row: VersionRow): StoredVersion {
  return {
    id: row.id,
    workflowId: row.workflowId,
    number: row.number,
    source: row.source,
    contentHash: row.contentHash,
    format: row.format,
    parsed: row.parsed,
    valid: row.valid,
    errors: row.errors as LocatedIssue[],
    warnings: row.warnings as LocatedIssue[],
    origin: row.origin as VersionOrigin,
    importedFileName: row.importedFileName,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
  };
}

/** A version as its row — of a workflow, or loose (an imported run's, plan 33). */
export function versionRow(workflowId: string | null, number: number, version: NewVersion) {
  return {
    id: version.id,
    workflowId,
    number,
    source: version.source,
    contentHash: version.contentHash,
    format: version.format,
    parsed: version.parsed === null ? null : { ...version.parsed },
    valid: version.valid,
    errors: [...version.errors],
    warnings: [...version.warnings],
    origin: version.origin,
    importedFileName: version.importedFileName,
    createdAt: version.createdAt,
    createdBy: version.createdBy,
  };
}

/**
 * The workflows of each person, in PostgreSQL (plan 32, B-12).
 *
 * A version is never updated: saving locks the row of the workflow (`FOR UPDATE`) and writes the
 * next number in the same transaction, so two saves of the same version race and only one passes
 * (S-50). The log says ids, numbers and counts: never a text, a name or an error.
 */
@Injectable()
export class DrizzleWorkflowRepository implements WorkflowRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async create(
    workflow: {
      readonly id: string;
      readonly userId: string;
      readonly name: string;
      readonly template?: string | null;
    },
    version: NewVersion,
  ): Promise<StoredWorkflow> {
    const now = version.createdAt;
    await this.context.db.transaction(async (tx) => {
      await runLogged(
        this.context.logger,
        'workflow.insert',
        tx.insert(workflows).values({ ...workflow, createdAt: now, updatedAt: now }),
      );
      await runLogged(
        this.context.logger,
        'workflow.version.insert',
        tx.insert(workflowVersions).values(versionRow(workflow.id, 1, version)),
      );
    });
    return (await this.find(workflow.id, workflow.userId)) as StoredWorkflow;
  }

  find(workflowId: string, userId: string): Promise<StoredWorkflow | null> {
    return this.findWhere(
      'workflow.find',
      and(eq(workflows.id, workflowId), eq(workflows.userId, userId), isNull(workflows.deletedAt)),
    );
  }

  findTemplate(userId: string, template: string): Promise<StoredWorkflow | null> {
    return this.findWhere(
      'workflow.findTemplate',
      and(
        eq(workflows.userId, userId),
        eq(workflows.template, template),
        isNull(workflows.deletedAt),
      ),
    );
  }

  /** The one workflow [where] selects, whole — or `null`. */
  private async findWhere(op: string, where: SQL | undefined): Promise<StoredWorkflow | null> {
    const [row] = await runLogged(
      this.context.logger,
      op,
      this.context.db.select().from(workflows).where(where),
    );
    return row === undefined ? null : this.assemble(this.context.db, row);
  }

  async list(userId: string): Promise<readonly WorkflowListing[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflow.list',
      this.context.db
        .select()
        .from(workflows)
        .where(
          and(
            eq(workflows.userId, userId),
            isNull(workflows.deletedAt),
            isNull(workflows.template),
          ),
        )
        .orderBy(desc(workflows.updatedAt)),
    );
    if (rows.length === 0) {
      return [];
    }

    const ids = rows.map((row) => row.id);
    const versions = await runLogged(
      this.context.logger,
      'workflow.list.versions',
      this.context.db
        .select()
        .from(workflowVersions)
        .where(inArray(workflowVersions.workflowId, ids))
        .orderBy(desc(workflowVersions.number)),
    );
    const runs = await runLogged(
      this.context.logger,
      'workflow.list.lastRuns',
      this.context.db
        .selectDistinctOn([workflowRuns.workflowId], {
          workflowId: workflowRuns.workflowId,
          id: workflowRuns.id,
          status: workflowRuns.status,
          startedAt: workflowRuns.startedAt,
        })
        .from(workflowRuns)
        .where(inArray(workflowRuns.workflowId, ids))
        .orderBy(workflowRuns.workflowId, desc(workflowRuns.createdAt)),
    );

    return rows.map((row) => {
      const own = versions.filter((version) => version.workflowId === row.id);
      const active = own.find((version) => version.number === row.activeVersion);
      const lastRun = runs.find((run) => run.workflowId === row.id);
      return {
        id: row.id,
        name: row.name,
        latest: toVersion(own[0] as VersionRow),
        active: active === undefined ? null : toVersion(active),
        lastRun:
          lastRun === undefined
            ? null
            : { id: lastRun.id, status: lastRun.status, startedAt: lastRun.startedAt },
        updatedAt: row.updatedAt,
      };
    });
  }

  async versions(workflowId: string): Promise<readonly StoredVersion[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflow.versions',
      this.context.db
        .select()
        .from(workflowVersions)
        .where(eq(workflowVersions.workflowId, workflowId))
        .orderBy(desc(workflowVersions.number)),
    );
    return rows.map(toVersion);
  }

  async runsByVersion(workflowId: string): Promise<ReadonlyMap<number, number>> {
    const rows = await runLogged(
      this.context.logger,
      'workflow.runsByVersion',
      this.context.db
        .select({ number: workflowVersions.number, runs: count(workflowRuns.id) })
        .from(workflowVersions)
        .innerJoin(workflowRuns, eq(workflowRuns.versionId, workflowVersions.id))
        .where(eq(workflowVersions.workflowId, workflowId))
        .groupBy(workflowVersions.number),
    );
    return new Map(rows.map((row) => [row.number, row.runs]));
  }

  async version(workflowId: string, number: number): Promise<StoredVersion | null> {
    const [row] = await runLogged(
      this.context.logger,
      'workflow.version',
      this.context.db
        .select()
        .from(workflowVersions)
        .where(
          and(eq(workflowVersions.workflowId, workflowId), eq(workflowVersions.number, number)),
        ),
    );
    return row === undefined ? null : toVersion(row);
  }

  async versionById(versionId: string): Promise<StoredVersion | null> {
    const [row] = await runLogged(
      this.context.logger,
      'workflow.versionById',
      this.context.db.select().from(workflowVersions).where(eq(workflowVersions.id, versionId)),
    );
    return row === undefined ? null : toVersion(row);
  }

  async saveVersion(
    workflowId: string,
    expected: number | null,
    name: string,
    version: NewVersion,
  ): Promise<SaveOutcome> {
    return this.context.db.transaction(async (tx) => {
      const [locked] = await runLogged(
        this.context.logger,
        'workflow.lock',
        tx.select().from(workflows).where(eq(workflows.id, workflowId)).for('update'),
      );
      const latest = await this.latest(tx, workflowId);
      if (expected !== null && latest.number !== expected) {
        return { kind: 'stale', current: latest } as const;
      }
      if (latest.contentHash === version.contentHash) {
        return {
          kind: 'unchanged',
          workflow: await this.assemble(tx, locked as WorkflowRow),
        } as const;
      }

      await runLogged(
        this.context.logger,
        'workflow.version.insert',
        tx.insert(workflowVersions).values(versionRow(workflowId, latest.number + 1, version)),
      );
      const [updated] = await runLogged(
        this.context.logger,
        'workflow.touch',
        tx
          .update(workflows)
          .set({ name, updatedAt: version.createdAt })
          .where(eq(workflows.id, workflowId))
          .returning(),
      );
      return {
        kind: 'created',
        workflow: await this.assemble(tx, updated as WorkflowRow),
      } as const;
    });
  }

  async activate(
    workflowId: string,
    activation: { readonly id: string } & ActivationRecord,
  ): Promise<void> {
    await this.context.db.transaction(async (tx) => {
      await this.closeActivation(
        tx,
        workflowId,
        activation.activatedAt,
        activation.activatedBy,
        'replaced',
      );
      await runLogged(
        this.context.logger,
        'workflow.activation.insert',
        tx.insert(workflowActivations).values({ ...activation, workflowId }),
      );
      await runLogged(
        this.context.logger,
        'workflow.activate',
        tx
          .update(workflows)
          .set({ activeVersion: activation.version })
          .where(eq(workflows.id, workflowId)),
      );
    });
  }

  async activations(workflowId: string): Promise<readonly ActivationPeriod[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflow.activations',
      this.context.db
        .select({
          version: workflowActivations.version,
          activatedAt: workflowActivations.activatedAt,
          deactivatedAt: workflowActivations.deactivatedAt,
          reason: workflowActivations.reason,
        })
        .from(workflowActivations)
        .where(eq(workflowActivations.workflowId, workflowId))
        .orderBy(desc(workflowActivations.activatedAt), desc(workflowActivations.id)),
    );
    return rows;
  }

  async deactivate(workflowId: string, at: Date, by: string, reason: string): Promise<boolean> {
    return this.context.db.transaction(async (tx) => {
      const closed = await this.closeActivation(tx, workflowId, at, by, reason);
      if (closed) {
        await runLogged(
          this.context.logger,
          'workflow.deactivate',
          tx.update(workflows).set({ activeVersion: null }).where(eq(workflows.id, workflowId)),
        );
      }
      return closed;
    });
  }

  async remove(workflowId: string, at: Date): Promise<RemovalOutcome> {
    const [used] = await runLogged(
      this.context.logger,
      'workflow.runCount',
      this.context.db
        .select({ runs: count() })
        .from(workflowRuns)
        .where(eq(workflowRuns.workflowId, workflowId)),
    );
    if ((used as { runs: number }).runs > 0) {
      await runLogged(
        this.context.logger,
        'workflow.hide',
        this.context.db
          .update(workflows)
          .set({ deletedAt: at })
          .where(eq(workflows.id, workflowId)),
      );
      return 'hidden';
    }
    await runLogged(
      this.context.logger,
      'workflow.delete',
      this.context.db.delete(workflows).where(eq(workflows.id, workflowId)),
    );
    return 'deleted';
  }

  async paused(userId: string): Promise<boolean> {
    const [row] = await runLogged(
      this.context.logger,
      'workflow.settings',
      this.context.db.select().from(workflowSettings).where(eq(workflowSettings.userId, userId)),
    );
    return row?.paused ?? false;
  }

  async setPaused(userId: string, paused: boolean, at: Date): Promise<void> {
    await runLogged(
      this.context.logger,
      'workflow.settings.upsert',
      this.context.db
        .insert(workflowSettings)
        .values({ userId, paused, updatedAt: at })
        .onConflictDoUpdate({
          target: workflowSettings.userId,
          set: { paused, updatedAt: at },
          setWhere: sql`${workflowSettings.paused} IS DISTINCT FROM ${paused}`,
        }),
    );
  }

  async heldCount(userId: string): Promise<number> {
    const [row] = await runLogged(
      this.context.logger,
      'workflow.held.count',
      this.context.db
        .select({ held: count() })
        .from(workflowHeldTriggers)
        .where(eq(workflowHeldTriggers.userId, userId)),
    );
    return (row as { held: number }).held;
  }

  async activeWorkflows(): Promise<readonly ActiveWorkflow[]> {
    return this.active(isNotNull(workflows.activeVersion));
  }

  async activeWorkflow(workflowId: string): Promise<ActiveWorkflow | null> {
    const [found] = await this.active(eq(workflows.id, workflowId));
    return found ?? null;
  }

  async hold(trigger: HeldTrigger): Promise<'held' | 'duplicate'> {
    const inserted = await runLogged(
      this.context.logger,
      'workflow.held.insert',
      this.context.db
        .insert(workflowHeldTriggers)
        .values({
          ...trigger,
          fact: { ...trigger.fact },
          manual: trigger.manual === null ? null : { ...trigger.manual },
        })
        .onConflictDoNothing({
          target: [workflowHeldTriggers.workflowId, workflowHeldTriggers.eventId],
        })
        .returning({ id: workflowHeldTriggers.id }),
    );
    return inserted.length > 0 ? 'held' : 'duplicate';
  }

  async heldCountOf(workflowId: string): Promise<number> {
    const [row] = await runLogged(
      this.context.logger,
      'workflow.held.countOf',
      this.context.db
        .select({ held: count() })
        .from(workflowHeldTriggers)
        .where(eq(workflowHeldTriggers.workflowId, workflowId)),
    );
    return (row as { held: number }).held;
  }

  async heldOf(userId: string): Promise<readonly HeldTrigger[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflow.held.of',
      this.context.db
        .select()
        .from(workflowHeldTriggers)
        .where(eq(workflowHeldTriggers.userId, userId))
        .orderBy(asc(workflowHeldTriggers.receivedAt), asc(workflowHeldTriggers.id)),
    );
    return rows;
  }

  async releaseHeld(id: string): Promise<boolean> {
    const deleted = await runLogged(
      this.context.logger,
      'workflow.held.release',
      this.context.db
        .delete(workflowHeldTriggers)
        .where(eq(workflowHeldTriggers.id, id))
        .returning({ id: workflowHeldTriggers.id }),
    );
    return deleted.length > 0;
  }

  async dropHeldOf(workflowId: string): Promise<number> {
    const deleted = await runLogged(
      this.context.logger,
      'workflow.held.dropOf',
      this.context.db
        .delete(workflowHeldTriggers)
        .where(eq(workflowHeldTriggers.workflowId, workflowId))
        .returning({ id: workflowHeldTriggers.id }),
    );
    return deleted.length;
  }

  async dropExpiredHeld(now: Date): Promise<number> {
    const deleted = await runLogged(
      this.context.logger,
      'workflow.held.dropExpired',
      this.context.db
        .delete(workflowHeldTriggers)
        .where(lt(workflowHeldTriggers.expiresAt, now))
        .returning({ id: workflowHeldTriggers.id }),
    );
    return deleted.length;
  }

  /** The workflows that are on and match [condition], each with its active version. */
  private async active(condition: ReturnType<typeof eq>): Promise<ActiveWorkflow[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflow.active',
      this.context.db
        .select({
          workflow: workflows,
          version: workflowVersions,
          // The language of the activation in force (plan 37, D-28).
          locale: sql<
            string | null
          >`(SELECT ${workflowActivations.locale} FROM ${workflowActivations}
            WHERE ${workflowActivations.workflowId} = ${workflows.id}
              AND ${workflowActivations.deactivatedAt} IS NULL
            ORDER BY ${workflowActivations.activatedAt} DESC LIMIT 1)`,
        })
        .from(workflows)
        .innerJoin(
          workflowVersions,
          and(
            eq(workflowVersions.workflowId, workflows.id),
            eq(workflowVersions.number, workflows.activeVersion),
          ),
        )
        .where(and(condition, isNull(workflows.deletedAt))),
    );
    return rows.map((row) => ({
      id: row.workflow.id,
      userId: row.workflow.userId,
      name: row.workflow.name,
      version: toVersion(row.version),
      locale: row.locale,
    }));
  }

  /** Ends the open activation of the workflow; whether there was one. */
  private async closeActivation(
    tx: Transaction,
    workflowId: string,
    at: Date,
    by: string,
    reason: string,
  ): Promise<boolean> {
    // The workflow's row first: two activations at once take turns, and the second closes the line
    // the first opened — one line stays open (plan 42, S-58).
    await runLogged(
      this.context.logger,
      'workflow.activation.lock',
      tx
        .select({ id: workflows.id })
        .from(workflows)
        .where(eq(workflows.id, workflowId))
        .for('update'),
    );
    const closed = await runLogged(
      this.context.logger,
      'workflow.activation.close',
      tx
        .update(workflowActivations)
        .set({ deactivatedAt: at, deactivatedBy: by, reason })
        .where(
          and(
            eq(workflowActivations.workflowId, workflowId),
            isNull(workflowActivations.deactivatedAt),
          ),
        )
        .returning({ id: workflowActivations.id }),
    );
    return closed.length > 0;
  }

  private async latest(reader: Reader, workflowId: string): Promise<StoredVersion> {
    const [row] = await runLogged(
      this.context.logger,
      'workflow.version.latest',
      reader
        .select()
        .from(workflowVersions)
        .where(eq(workflowVersions.workflowId, workflowId))
        .orderBy(desc(workflowVersions.number))
        .limit(1),
    );
    return toVersion(row as VersionRow);
  }

  private async assemble(reader: Reader, row: WorkflowRow): Promise<StoredWorkflow> {
    // The most recent activation: the current one while it is open, and the last turned on once
    // it closed — a new one always closes the one before (D-68).
    const [latest, [activation]] = await Promise.all([
      this.latest(reader, row.id),
      runLogged(
        this.context.logger,
        'workflow.activation.last',
        reader
          .select()
          .from(workflowActivations)
          .where(eq(workflowActivations.workflowId, row.id))
          .orderBy(desc(workflowActivations.activatedAt), desc(workflowActivations.id))
          .limit(1),
      ),
    ]);
    const last =
      activation === undefined
        ? null
        : {
            version: activation.version,
            contentHash: activation.contentHash,
            activatedAt: activation.activatedAt,
            activatedBy: activation.activatedBy,
          };
    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      latest,
      active: activation?.deactivatedAt === null ? last : null,
      lastActivation: last,
    };
  }
}
