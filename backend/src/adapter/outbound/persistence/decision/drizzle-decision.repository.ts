import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  DecisionRepository,
  RecentDecisionPage,
  SettledDecision,
} from '@application/decision';
import type { UserId } from '@domain/auth';
import type { Decision } from '@domain/decision';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { decisions } from '@infra/database/schema';
import { runLogged } from '../query-logging';
import { toDecision, toDecisionChange, toDecisionRow } from './decision.mapper';

/** The most open decisions one person's box reads at once — the page of the contract. */
const OPEN_LIMIT = 200;

/**
 * `decisions`, in PostgreSQL (plan 31, B-05).
 *
 * Every change goes through `status = 'open'` — that predicate, not a lock, is what makes the first
 * answer win between processes, and what lets the deadline job race a person (S-22, S-67). The
 * owner is in the predicate of every read of a person's box. The log says ids, states and counts:
 * never a title, a context or an answer (the SQL is parameterised and the values are counted).
 *
 * The cursor of the recent page is `<closed_at in ms>.<id>`, opaque to the client.
 */
/**
 * Only the decisions that were opened here: one that came with an imported run never reaches the
 * box, its reminders, its deadline nor its push — by the query, not by each caller (plan 33, D-14,
 * R-07). `find` still reads it, so an answer to it is refused for what it is.
 */
const NATIVE = eq(decisions.origin, 'native');

@Injectable()
export class DrizzleDecisionRepository implements DecisionRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async open(
    decision: Decision,
  ): Promise<{ readonly decision: Decision; readonly created: boolean }> {
    const inserted = await runLogged(
      this.context.logger,
      'decision.open',
      this.context.db
        .insert(decisions)
        .values(toDecisionRow(decision))
        .onConflictDoNothing({ target: [decisions.userId, decisions.idempotencyKey] })
        .returning(),
    );
    const row = inserted[0];
    if (row !== undefined) {
      return { decision: toDecision(row), created: true };
    }

    const state = decision.snapshot();
    const [existing] = await runLogged(
      this.context.logger,
      'decision.findByKey',
      this.context.db
        .select()
        .from(decisions)
        .where(
          and(
            eq(decisions.userId, state.userId.value),
            eq(decisions.idempotencyKey, state.idempotencyKey),
          ),
        )
        .limit(1),
    );

    // The conflict that sent us here is a row that exists; reading nothing back would be a row
    // deleted in between, which the purge never does to an open decision.
    return { decision: existing === undefined ? decision : toDecision(existing), created: false };
  }

  async find(id: string): Promise<Decision | null> {
    const [row] = await runLogged(
      this.context.logger,
      'decision.find',
      this.context.db.select().from(decisions).where(eq(decisions.id, id)).limit(1),
    );

    return row === undefined ? null : toDecision(row);
  }

  async openOf(userId: UserId): Promise<readonly Decision[]> {
    const rows = await runLogged(
      this.context.logger,
      'decision.openOf',
      this.context.db
        .select()
        .from(decisions)
        .where(and(eq(decisions.userId, userId.value), NATIVE, eq(decisions.status, 'open')))
        .orderBy(asc(decisions.createdAt), asc(decisions.id))
        .limit(OPEN_LIMIT),
    );

    return rows.map(toDecision);
  }

  async recentOf(userId: UserId, cursor: string | null, size: number): Promise<RecentDecisionPage> {
    const after = decodeCursor(cursor);
    const owner = and(eq(decisions.userId, userId.value), NATIVE, isNotNull(decisions.closedAt));
    const rows = await runLogged(
      this.context.logger,
      'decision.recentOf',
      this.context.db
        .select()
        .from(decisions)
        .where(
          after === null
            ? owner
            : and(
                owner,
                or(
                  lt(decisions.closedAt, after.closedAt),
                  and(eq(decisions.closedAt, after.closedAt), lt(decisions.id, after.id)),
                ),
              ),
        )
        .orderBy(desc(decisions.closedAt), desc(decisions.id))
        .limit(size + 1),
    );
    const shown = rows.slice(0, size);
    const last = shown.at(-1);

    return {
      decisions: shown.map(toDecision),
      nextCursor:
        rows.length > size && last?.closedAt != null
          ? `${String(last.closedAt.getTime())}.${last.id}`
          : null,
    };
  }

  async settle(next: Decision): Promise<SettledDecision> {
    return this.context.db.transaction(async (tx) => {
      const updated = await runLogged(
        this.context.logger,
        'decision.settle',
        tx
          .update(decisions)
          .set(toDecisionChange(next))
          .where(and(eq(decisions.id, next.id), eq(decisions.status, 'open')))
          .returning(),
      );
      const row = updated[0];
      if (row !== undefined) {
        return { decision: toDecision(row), won: true };
      }

      const [current] = await runLogged(
        this.context.logger,
        'decision.winner',
        tx.select().from(decisions).where(eq(decisions.id, next.id)).limit(1),
      );

      return { decision: current === undefined ? next : toDecision(current), won: false };
    });
  }

  async markSeen(userId: UserId, id: string, at: Date): Promise<void> {
    await runLogged(
      this.context.logger,
      'decision.markSeen',
      this.context.db
        .update(decisions)
        .set({ seenAt: at })
        .where(
          and(eq(decisions.id, id), eq(decisions.userId, userId.value), isNull(decisions.seenAt)),
        ),
    );
  }

  async dueAt(now: Date, limit: number): Promise<readonly Decision[]> {
    const rows = await this.openHere(
      'decision.dueAt',
      lte(decisions.deadline, now),
      asc(decisions.deadline),
      limit,
    );

    return rows.map(toDecision);
  }

  async remindable(steps: number, limit: number): Promise<readonly Decision[]> {
    const rows = await this.openHere(
      'decision.remindable',
      and(
        isNotNull(decisions.blocks),
        isNull(decisions.seenAt),
        lt(decisions.remindersSent, steps),
      ) as SQL,
      asc(decisions.createdAt),
      limit,
    );

    return rows.map(toDecision);
  }

  /** The open decisions opened here that [condition] picks, in [order], at most [limit]. */
  private openHere(operation: string, condition: SQL, order: SQL, limit: number) {
    return runLogged(
      this.context.logger,
      operation,
      this.context.db
        .select()
        .from(decisions)
        .where(and(eq(decisions.status, 'open'), NATIVE, condition))
        .orderBy(order)
        .limit(limit),
    );
  }

  async recordReminder(id: string, from: number, to: number): Promise<boolean> {
    const updated = await runLogged(
      this.context.logger,
      'decision.recordReminder',
      this.context.db
        .update(decisions)
        .set({ remindersSent: to })
        .where(
          and(
            eq(decisions.id, id),
            eq(decisions.status, 'open'),
            isNull(decisions.seenAt),
            eq(decisions.remindersSent, from),
          ),
        )
        .returning({ id: decisions.id }),
    );

    return updated.length > 0;
  }

  async purgeClosedBefore(cutoff: Date): Promise<number> {
    const removed = await runLogged(
      this.context.logger,
      'decision.purge',
      this.context.db
        .delete(decisions)
        .where(
          and(
            lt(decisions.closedAt, cutoff),
            // The decision of an execution leaves with the execution (D-12, plan 33).
            or(isNull(decisions.sourceRef), sql`NOT (${decisions.sourceRef} ? 'runId')`),
          ),
        )
        .returning({ id: decisions.id }),
    );

    return removed.length;
  }
}

/** The position a recent page continues from, or `null` for the first page. */
function decodeCursor(cursor: string | null): { closedAt: Date; id: string } | null {
  if (cursor === null) {
    return null;
  }

  const dot = cursor.indexOf('.');
  return { closedAt: new Date(Number(cursor.slice(0, dot))), id: cursor.slice(dot + 1) };
}
