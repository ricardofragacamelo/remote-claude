import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm';

import type { BudgetAlert, BudgetRepository } from '@application/usage';
import {
  BUDGET_MODES,
  BUDGET_PERIODS,
  BUDGET_SCOPES,
  BUDGET_UNITS,
  UsdAmount,
} from '@domain/usage';
import type { Budget, BudgetUnit, Period } from '@domain/usage';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { usageBudgetAlerts, usageBudgets } from '@infra/database/schema';
import { describedBy, runLogged } from '../query-logging';
import { underFolder } from './usage-sql';

type BudgetRow = typeof usageBudgets.$inferSelect;
type AlertRow = typeof usageBudgetAlerts.$inferSelect;

/** [value] if it is one of [allowed], else [fallback] — the CHECKs make the fallback unreachable. */
function oneOf<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** A `numeric` of the database as units of [unit]: nano-dollars, or whole tokens. */
export function unitsOf(text: string, unit: BudgetUnit): bigint {
  return unit === 'usd' ? (UsdAmount.parse(text)?.nanos ?? 0n) : BigInt(text.split('.')[0] ?? '0');
}

/** Units of [unit] as the `numeric` the column keeps. */
export function numericOf(units: bigint, unit: BudgetUnit): string {
  return unit === 'usd'
    ? (UsdAmount.fromNanos(units) ?? UsdAmount.ZERO).toDecimal()
    : units.toString();
}

function budgetOf(row: BudgetRow): Budget {
  const unit = oneOf(row.unit, BUDGET_UNITS, 'usd');
  return {
    id: row.id,
    userId: row.userId,
    scope: oneOf(row.scope, BUDGET_SCOPES, 'user'),
    folder: row.folder,
    period: oneOf(row.period, BUDGET_PERIODS, 'day'),
    unit,
    limit: unitsOf(row.limitValue, unit),
    thresholds: row.thresholds,
    mode: oneOf(row.mode, BUDGET_MODES, 'notify'),
    push: row.push,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  };
}

function rowOf(budget: Budget): typeof usageBudgets.$inferInsert {
  return {
    id: budget.id,
    userId: budget.userId,
    scope: budget.scope,
    folder: budget.folder,
    period: budget.period,
    unit: budget.unit,
    limitValue: numericOf(budget.limit, budget.unit),
    thresholds: [...budget.thresholds],
    mode: budget.mode,
    push: budget.push,
    createdAt: budget.createdAt,
    updatedAt: budget.updatedAt,
    deletedAt: budget.deletedAt,
  };
}

/** Alerts keep the spend and the limit in the units of their budget — read back as given. */
function alertOf(row: AlertRow, unit: BudgetUnit): BudgetAlert {
  return {
    id: row.id,
    budgetId: row.budgetId,
    userId: row.userId,
    periodStart: row.periodStart,
    threshold: row.threshold,
    spent: unitsOf(row.spent, unit),
    limit: unitsOf(row.limitValue, unit),
    createdAt: row.createdAt,
    seenAt: row.seenAt,
  };
}

/**
 * `usage_budgets` and `usage_budget_alerts`, in PostgreSQL (plan 16, B-24, B-25). An alert is
 * `INSERT … ON CONFLICT DO NOTHING` on `(budget_id, period_start, threshold)`: two sessions crossing
 * the same threshold at once leave one row, and only the writer that kept it hears of it (S-99).
 */
@Injectable()
export class DrizzleBudgetRepository implements BudgetRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async live(userId: string): Promise<readonly Budget[]> {
    const rows = await runLogged(
      this.context.logger,
      'usage.budgets.live',
      this.context.db
        .select()
        .from(usageBudgets)
        .where(and(eq(usageBudgets.userId, userId), isNull(usageBudgets.deletedAt)))
        .orderBy(asc(usageBudgets.createdAt), asc(usageBudgets.id)),
    );
    return rows.map(budgetOf);
  }

  async find(budgetId: string): Promise<Budget | null> {
    const rows = await runLogged(
      this.context.logger,
      'usage.budgets.find',
      this.context.db.select().from(usageBudgets).where(eq(usageBudgets.id, budgetId)).limit(1),
    );
    return rows[0] === undefined ? null : budgetOf(rows[0]);
  }

  async liveOfScope(
    budget: Pick<Budget, 'userId' | 'scope' | 'folder' | 'period'>,
  ): Promise<Budget | null> {
    const live = await this.live(budget.userId);
    return (
      live.find(
        (candidate) =>
          candidate.scope === budget.scope &&
          candidate.folder === budget.folder &&
          candidate.period === budget.period,
      ) ?? null
    );
  }

  async insert(budget: Budget): Promise<Budget> {
    const [row] = await runLogged(
      this.context.logger,
      'usage.budgets.insert',
      this.context.db.insert(usageBudgets).values(rowOf(budget)).returning(),
    );
    return row === undefined ? budget : budgetOf(row);
  }

  async update(budget: Budget): Promise<Budget> {
    const [row] = await runLogged(
      this.context.logger,
      'usage.budgets.update',
      this.context.db
        .update(usageBudgets)
        .set(rowOf(budget))
        .where(eq(usageBudgets.id, budget.id))
        .returning(),
    );
    return row === undefined ? budget : budgetOf(row);
  }

  async blockingOwners(): Promise<readonly string[]> {
    const rows = await runLogged(
      this.context.logger,
      'usage.budgets.blockingOwners',
      this.context.db
        .selectDistinct({ userId: usageBudgets.userId })
        .from(usageBudgets)
        .where(and(eq(usageBudgets.mode, 'block'), isNull(usageBudgets.deletedAt))),
    );
    return rows.map((row) => row.userId);
  }

  async spentOf(budget: Budget, period: Period): Promise<bigint> {
    const folder =
      budget.scope === 'folder' && budget.folder !== null
        ? sql`AND ${underFolder(sql`t.workspace_path`, budget.folder)}`
        : sql``;
    const window = sql`t.user_id = ${budget.userId} AND t.completed_at >= ${period.start} AND t.completed_at < ${period.end} ${folder}`;
    const query =
      budget.unit === 'usd'
        ? sql`SELECT coalesce(sum(t.cost_usd), 0)::text AS spent FROM usage_turns t
              WHERE ${window} AND t.cost_usd IS NOT NULL`
        : sql`SELECT coalesce(sum(coalesce(m.tokens_input, 0) + coalesce(m.tokens_output, 0)
                + coalesce(m.tokens_cache_read, 0) + coalesce(m.tokens_cache_write, 0)), 0)::text AS spent
              FROM usage_turns t JOIN usage_turn_models m ON m.turn_id = t.turn_id
              WHERE ${window}`;
    const result = await runLogged(
      this.context.logger,
      'usage.budgets.spent',
      describedBy(this.context.db.execute(query)),
    );
    const row = result.rows[0] as { spent: string } | undefined;
    return unitsOf(row?.spent ?? '0', budget.unit);
  }

  async insertAlerts(alerts: readonly BudgetAlert[]): Promise<readonly BudgetAlert[]> {
    if (alerts.length === 0) {
      return [];
    }
    const unitOf = await this.unitsByBudget(alerts);
    const rows = await runLogged(
      this.context.logger,
      'usage.alerts.insert',
      this.context.db
        .insert(usageBudgetAlerts)
        .values(
          alerts.map((alert) => ({
            id: alert.id,
            budgetId: alert.budgetId,
            userId: alert.userId,
            periodStart: alert.periodStart,
            threshold: alert.threshold,
            spent: numericOf(alert.spent, unitOf(alert.budgetId)),
            limitValue: numericOf(alert.limit, unitOf(alert.budgetId)),
            createdAt: alert.createdAt,
            seenAt: alert.seenAt,
          })),
        )
        .onConflictDoNothing({
          target: [
            usageBudgetAlerts.budgetId,
            usageBudgetAlerts.periodStart,
            usageBudgetAlerts.threshold,
          ],
        })
        .returning(),
    );
    return rows.map((row) => alertOf(row, unitOf(row.budgetId)));
  }

  async alertsOf(
    userId: string,
    since: Date | null,
    limit: number,
  ): Promise<readonly BudgetAlert[]> {
    const rows = await runLogged(
      this.context.logger,
      'usage.alerts.of',
      this.context.db
        .select()
        .from(usageBudgetAlerts)
        .where(
          since === null
            ? eq(usageBudgetAlerts.userId, userId)
            : and(eq(usageBudgetAlerts.userId, userId), gte(usageBudgetAlerts.createdAt, since)),
        )
        .orderBy(desc(usageBudgetAlerts.createdAt), desc(usageBudgetAlerts.id))
        .limit(limit),
    );
    const unitOf = await this.unitsByBudget(rows);
    return rows.map((row) => alertOf(row, unitOf(row.budgetId)));
  }

  async markSeen(userId: string, alertId: string, at: Date): Promise<BudgetAlert | null> {
    await runLogged(
      this.context.logger,
      'usage.alerts.seen',
      this.context.db
        .update(usageBudgetAlerts)
        .set({ seenAt: at })
        .where(
          and(
            eq(usageBudgetAlerts.id, alertId),
            eq(usageBudgetAlerts.userId, userId),
            isNull(usageBudgetAlerts.seenAt),
          ),
        ),
    );
    const rows = await runLogged(
      this.context.logger,
      'usage.alerts.find',
      this.context.db
        .select()
        .from(usageBudgetAlerts)
        .where(and(eq(usageBudgetAlerts.id, alertId), eq(usageBudgetAlerts.userId, userId)))
        .limit(1),
    );
    const unitOf = await this.unitsByBudget(rows);
    return rows[0] === undefined ? null : alertOf(rows[0], unitOf(rows[0].budgetId));
  }

  /** The unit of each budget the alerts are of — what their numbers are read in. */
  private async unitsByBudget(
    alerts: readonly { readonly budgetId: string }[],
  ): Promise<(budgetId: string) => BudgetUnit> {
    const units = new Map<string, BudgetUnit>();
    for (const budgetId of new Set(alerts.map((alert) => alert.budgetId))) {
      const budget = await this.find(budgetId);
      units.set(budgetId, budget?.unit ?? 'usd');
    }
    return (budgetId) => units.get(budgetId) ?? 'usd';
  }
}
