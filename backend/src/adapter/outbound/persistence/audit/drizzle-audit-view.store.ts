import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type { AuditView, AuditViewStore, AuditViewWrite } from '@application/audit';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { auditSavedViews } from '@infra/database/schema';
import { runLogged } from '../query-logging';

/** What PostgreSQL says when a unique key refuses a row. */
const UNIQUE_VIOLATION = '23505';

type ViewRow = typeof auditSavedViews.$inferSelect;

/**
 * The saved views of the trail in PostgreSQL (plan 14, B-23) — a table of preferences, apart from
 * the append-only trail. Both unique keys live in the database, so a race between two tabs is settled
 * there, not by a read that came first.
 */
@Injectable()
export class DrizzleAuditViewStore implements AuditViewStore {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async listOf(userId: string): Promise<readonly AuditView[]> {
    const rows = await runLogged(
      this.context.logger,
      'audit.views.list',
      this.context.db
        .select()
        .from(auditSavedViews)
        .where(eq(auditSavedViews.userId, userId))
        .orderBy(asc(auditSavedViews.name)),
    );
    return rows.map(viewOf);
  }

  async countOf(userId: string): Promise<number> {
    const rows = await runLogged(
      this.context.logger,
      'audit.views.count',
      this.context.db
        .select({ count: count() })
        .from(auditSavedViews)
        .where(eq(auditSavedViews.userId, userId)),
    );
    return rows[0]?.count ?? 0;
  }

  find(viewId: string): Promise<AuditView | null> {
    return this.firstWhere('audit.views.find', eq(auditSavedViews.id, viewId));
  }

  findByRequest(userId: string, requestKey: string): Promise<AuditView | null> {
    return this.firstWhere(
      'audit.views.byRequest',
      and(eq(auditSavedViews.userId, userId), eq(auditSavedViews.requestKey, requestKey)),
    );
  }

  /** The one view the condition finds, or none. */
  private async firstWhere(
    operation: string,
    condition: SQL | undefined,
  ): Promise<AuditView | null> {
    const rows = await runLogged(
      this.context.logger,
      operation,
      this.context.db.select().from(auditSavedViews).where(condition).limit(1),
    );
    return rows.map(viewOf)[0] ?? null;
  }

  async insert(view: AuditView, requestKey: string | null): Promise<AuditViewWrite> {
    const inserted = await runLogged(
      this.context.logger,
      'audit.views.insert',
      this.context.db
        .insert(auditSavedViews)
        .values({ ...view, filters: { ...view.filters }, requestKey })
        .onConflictDoNothing()
        .returning({ id: auditSavedViews.id }),
    );
    return inserted.length === 0 ? 'nameTaken' : 'written';
  }

  async update(view: AuditView): Promise<AuditViewWrite> {
    try {
      await runLogged(
        this.context.logger,
        'audit.views.update',
        this.context.db
          .update(auditSavedViews)
          .set({ name: view.name, filters: { ...view.filters }, updatedAt: view.updatedAt })
          .where(eq(auditSavedViews.id, view.id)),
      );
      return 'written';
    } catch (error) {
      if (isUniqueViolation(error)) {
        return 'nameTaken';
      }
      throw error;
    }
  }

  async remove(viewId: string): Promise<void> {
    await runLogged(
      this.context.logger,
      'audit.views.remove',
      this.context.db.delete(auditSavedViews).where(eq(auditSavedViews.id, viewId)),
    );
  }
}

function viewOf(row: ViewRow): AuditView {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    filters: row.filters,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Whether a unique key refused the write — the driver's error, or the cause it wraps. */
function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: unknown; cause?: { code?: unknown } } | null)?.code;
  const causeCode = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return code === UNIQUE_VIOLATION || causeCode === UNIQUE_VIOLATION;
}
