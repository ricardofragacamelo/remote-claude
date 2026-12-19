import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lte } from 'drizzle-orm';

import type {
  NewSchedule,
  ScheduleMiss,
  ScheduleMissReason,
  ScheduleMove,
  StoredSchedule,
  WorkflowSchedules,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { workflowSchedules } from '@infra/database/schema';
import { runLogged } from '../query-logging';

type Row = typeof workflowSchedules.$inferSelect;

/** A miss as the column keeps it: the time as an ISO instant. */
interface StoredMiss {
  readonly at: string;
  readonly reason: ScheduleMissReason;
  readonly skipped: number;
}

function missOf(stored: StoredMiss): ScheduleMiss {
  return { at: new Date(stored.at), reason: stored.reason, skipped: stored.skipped };
}

function storedMiss(miss: ScheduleMiss): StoredMiss {
  return { at: miss.at.toISOString(), reason: miss.reason, skipped: miss.skipped };
}

function scheduleOf(row: Row): StoredSchedule {
  return {
    workflowId: row.workflowId,
    userId: row.userId,
    version: row.version,
    cron: row.cron,
    timezone: row.timezone,
    nextFireAt: row.nextFireAt,
    lastFiredAt: row.lastFiredAt,
    lastEvaluatedAt: row.lastEvaluatedAt,
    missed: (row.missed as StoredMiss[]).map(missOf),
  };
}

/**
 * `workflow_schedules`, in PostgreSQL (plan 37, B-12, B-13, migration `0059`): one row per workflow
 * whose active version has a `schedule`. A pass moves a row on with one `UPDATE` whose `WHERE` names
 * the `next_fire_at` and the `version` it read — two passes never both move it (S-83).
 */
@Injectable()
export class DrizzleWorkflowSchedules implements WorkflowSchedules {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async find(workflowId: string): Promise<StoredSchedule | null> {
    const rows = await this.select(
      'workflowSchedules.find',
      eq(workflowSchedules.workflowId, workflowId),
    );
    return rows[0] ?? null;
  }

  ofUser(userId: string): Promise<readonly StoredSchedule[]> {
    return this.select('workflowSchedules.ofUser', eq(workflowSchedules.userId, userId));
  }

  all(): Promise<readonly StoredSchedule[]> {
    return this.select('workflowSchedules.all', undefined);
  }

  due(now: Date): Promise<readonly StoredSchedule[]> {
    return this.select('workflowSchedules.due', lte(workflowSchedules.nextFireAt, now));
  }

  async put(schedule: NewSchedule): Promise<StoredSchedule> {
    const { evaluatedAt, ...written } = schedule;
    const values = { ...written, lastFiredAt: null, lastEvaluatedAt: evaluatedAt, missed: [] };
    const rows = await runLogged(
      this.context.logger,
      'workflowSchedules.put',
      this.context.db
        .insert(workflowSchedules)
        .values(values)
        .onConflictDoUpdate({ target: workflowSchedules.workflowId, set: values })
        .returning(),
    );
    return scheduleOf(rows[0] as Row);
  }

  async remove(workflowId: string): Promise<boolean> {
    const rows = await runLogged(
      this.context.logger,
      'workflowSchedules.remove',
      this.context.db
        .delete(workflowSchedules)
        .where(eq(workflowSchedules.workflowId, workflowId))
        .returning({ workflowId: workflowSchedules.workflowId }),
    );
    return rows.length > 0;
  }

  async move(
    expected: Pick<StoredSchedule, 'workflowId' | 'nextFireAt' | 'version'>,
    move: ScheduleMove,
  ): Promise<StoredSchedule | null> {
    const rows = await runLogged(
      this.context.logger,
      'workflowSchedules.move',
      this.context.db
        .update(workflowSchedules)
        .set({
          nextFireAt: move.nextFireAt,
          lastEvaluatedAt: move.evaluatedAt,
          ...(move.firedAt === null ? {} : { lastFiredAt: move.firedAt }),
          missed: move.missed.map(storedMiss),
        })
        .where(
          and(
            eq(workflowSchedules.workflowId, expected.workflowId),
            eq(workflowSchedules.nextFireAt, expected.nextFireAt),
            eq(workflowSchedules.version, expected.version),
          ),
        )
        .returning(),
    );
    const row = rows[0];
    return row === undefined ? null : scheduleOf(row);
  }

  async looked(now: Date): Promise<number> {
    const rows = await runLogged(
      this.context.logger,
      'workflowSchedules.looked',
      this.context.db
        .update(workflowSchedules)
        .set({ lastEvaluatedAt: now })
        .where(gt(workflowSchedules.nextFireAt, now))
        .returning({ workflowId: workflowSchedules.workflowId }),
    );
    return rows.length;
  }

  /** The schedules [where] names, the soonest first. */
  private async select(
    op: string,
    where: ReturnType<typeof eq> | undefined,
  ): Promise<readonly StoredSchedule[]> {
    const query = this.context.db.select().from(workflowSchedules);
    const rows = await runLogged(
      this.context.logger,
      op,
      query.where(where).orderBy(workflowSchedules.nextFireAt),
    );
    return rows.map(scheduleOf);
  }
}
