import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type { RetentionGroup, RunRetentionStore } from '@application/workflow';
import { DEFAULT_RUNS_KEEP, retentionOf } from '@domain/workflow';
import type { RetainedRun, RunRetention, RunStatus } from '@domain/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { decisions, workflowRuns, workflowVersions } from '@infra/database/schema';
import { describedBy, runLogged } from '../query-logging';

/** A run, as the retention reads it. */
interface RetentionRow {
  readonly id: string;
  readonly userId: string;
  readonly workflowId: string | null;
  readonly origin: string;
  readonly status: string;
  readonly createdAt: Date;
  readonly finishedAt: Date | null;
}

const COLUMNS = {
  id: workflowRuns.id,
  userId: workflowRuns.userId,
  workflowId: workflowRuns.workflowId,
  origin: workflowRuns.origin,
  status: workflowRuns.status,
  createdAt: workflowRuns.createdAt,
  finishedAt: workflowRuns.finishedAt,
};

/**
 * The group a run is weighed in (D-10): its origin, and its workflow — or, without one (a loose
 * version, a workflow deleted), its user.
 */
function groupKey(row: RetentionRow): string {
  return `${row.origin}:${row.workflowId === null ? `user:${row.userId}` : row.workflowId}`;
}

function retained(row: RetentionRow): RetainedRun {
  return {
    id: row.id,
    origin: row.origin === 'imported' ? 'imported' : 'native',
    status: row.status as RunStatus,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
  };
}

/**
 * The runs the retention weighs and removes, in PostgreSQL (plan 33, B-11). The keep of a workflow is
 * the `runs` of its latest version; without one — a loose version, a deleted workflow — the default
 * (D-10). Removing a run is **one** transaction: the run — its timeline, links, remediations, waits
 * and logs go with it by cascade —, the decisions it opened (by their `source_ref`, as plan 31's
 * retention leaves them to it), and its loose version once no run uses it (S-46, S-51).
 */
@Injectable()
export class DrizzleRunRetentionStore implements RunRetentionStore {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async groups(): Promise<readonly RetentionGroup[]> {
    return this.grouped(await this.rows(undefined));
  }

  async groupOf(runId: string): Promise<RetentionGroup | null> {
    const [run] = await this.rows(eq(workflowRuns.id, runId));
    if (run === undefined) {
      return null;
    }
    const same =
      run.workflowId === null
        ? and(isNull(workflowRuns.workflowId), eq(workflowRuns.userId, run.userId))
        : eq(workflowRuns.workflowId, run.workflowId);
    const [group] = await this.grouped(
      await this.rows(and(eq(workflowRuns.origin, run.origin), same)),
    );
    return group ?? null;
  }

  async remove(runId: string): Promise<boolean> {
    return this.context.db.transaction(async (tx) => {
      const [run] = await runLogged(
        this.context.logger,
        'workflowRun.retention.read',
        tx
          .select({ versionId: workflowRuns.versionId })
          .from(workflowRuns)
          .where(eq(workflowRuns.id, runId))
          .for('update'),
      );
      if (run === undefined) {
        return false;
      }
      await runLogged(
        this.context.logger,
        'workflowRun.retention.decisions',
        tx.delete(decisions).where(sql`${decisions.sourceRef} ->> 'runId' = ${runId}`),
      );
      await runLogged(
        this.context.logger,
        'workflowRun.retention.run',
        tx.delete(workflowRuns).where(eq(workflowRuns.id, runId)),
      );
      await runLogged(
        this.context.logger,
        'workflowRun.retention.looseVersion',
        tx
          .delete(workflowVersions)
          .where(
            and(
              eq(workflowVersions.id, run.versionId),
              isNull(workflowVersions.workflowId),
              sql`NOT EXISTS (SELECT 1 FROM workflow_runs WHERE version_id = ${run.versionId})`,
            ),
          ),
      );
      return true;
    });
  }

  private rows(condition: SQL | undefined): Promise<RetentionRow[]> {
    return runLogged(
      this.context.logger,
      'workflowRun.retention.runs',
      this.context.db.select(COLUMNS).from(workflowRuns).where(condition),
    );
  }

  /** [rows] in their groups, each with the keep of its workflow — or the default. */
  private async grouped(rows: readonly RetentionRow[]): Promise<RetentionGroup[]> {
    const keeps = await this.keeps([
      ...new Set(rows.flatMap((row) => (row.workflowId === null ? [] : [row.workflowId]))),
    ]);
    const groups = new Map<string, { keep: RunRetention; runs: RetainedRun[] }>();
    for (const row of rows) {
      const key = groupKey(row);
      const group = groups.get(key) ?? {
        keep: (row.workflowId === null ? null : keeps.get(row.workflowId)) ?? DEFAULT_RUNS_KEEP,
        runs: [],
      };
      group.runs.push(retained(row));
      groups.set(key, group);
    }
    return [...groups.values()];
  }

  /** The `runs` of the latest version of each of [workflowIds], when it says one. */
  private async keeps(workflowIds: readonly string[]): Promise<ReadonlyMap<string, RunRetention>> {
    if (workflowIds.length === 0) {
      return new Map();
    }
    const listed = sql.join(
      workflowIds.map((id) => sql`${id}`),
      sql`, `,
    );
    const result = await runLogged(
      this.context.logger,
      'workflowRun.retention.keeps',
      describedBy(
        this.context.db.execute<{ workflow_id: string; runs: unknown }>(sql`
        SELECT DISTINCT ON (workflow_id) workflow_id, parsed -> 'runs' AS runs
        FROM workflow_versions WHERE workflow_id IN (${listed})
        ORDER BY workflow_id, number DESC`),
      ),
    );
    return new Map(
      result.rows.flatMap((row) => {
        const keep = retentionOf(row.runs);
        return keep === null ? [] : [[row.workflow_id, keep] as const];
      }),
    );
  }
}
