import { describe, expect, it } from 'vitest';

import {
  DrizzleBudgetRepository,
  numericOf,
  unitsOf,
} from '@adapter/outbound/persistence/usage/drizzle-budget.repository';
import type { Database } from '@infra/database/connection';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { aBudget, DOLLAR } from '../../../../../support/usage/budget-fixtures';

const AT = new Date('2026-11-29T12:00:00.000Z');

/**
 * A database answering each query, in order, with the next of [answers] — whatever the query is.
 * What reaches the defences a real PostgreSQL never lets happen: a value its CHECKs refuse, an
 * insert with nothing returned, an aggregate with no row.
 */
function aDatabase(answers: unknown[]): Database {
  const query: object = new Proxy(() => undefined, {
    get(_target, property) {
      if (property === 'then') {
        return (resolve: (value: unknown) => unknown) => resolve(answers.shift());
      }
      if (property === 'toSQL' || property === 'getQuery') {
        return () => ({ sql: 'select 1', params: [] });
      }
      return () => query;
    },
  });
  return query as Database;
}

const repositoryOver = (...answers: unknown[]): DrizzleBudgetRepository =>
  new DrizzleBudgetRepository(aPersistenceContext(aDatabase(answers)));

/** A row of `usage_budgets` with every column a test does not care about filled in. */
function aRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'b1',
    userId: 'auth|alice',
    scope: 'user',
    folder: null,
    period: 'day',
    unit: 'usd',
    limitValue: '10.000000000',
    thresholds: [50, 80, 100],
    mode: 'notify',
    push: false,
    createdAt: AT,
    updatedAt: AT,
    deletedAt: null,
    ...overrides,
  };
}

/** The defences of the budget repository the real database never exercises (plan 16, B-24). */
describe('DrizzleBudgetRepository — its defences', () => {
  it('reads a numeric as nano-dollars or whole tokens, and what is not one as zero', () => {
    expect(unitsOf('12.5', 'usd')).toBe(12_500_000_000n);
    expect(unitsOf('not a number', 'usd')).toBe(0n);
    expect(unitsOf('4200.000000000', 'tokens')).toBe(4_200n);
    expect(numericOf(1n, 'usd')).toBe('0.000000001');
    expect(numericOf(-1n, 'usd')).toBe('0.000000000');
    expect(numericOf(4_200n, 'tokens')).toBe('4200');
  });

  it('reads a value its CHECKs keep out as the most cautious one', async () => {
    const repository = repositoryOver([
      aRow({ scope: 'team', period: 'week', unit: 'eur', mode: 'maybe', limitValue: '3' }),
    ]);

    expect(await repository.find('b1')).toMatchObject({
      scope: 'user',
      period: 'day',
      unit: 'usd',
      mode: 'notify',
      limit: 3n * DOLLAR,
    });
  });

  it('answers the budget it was given when the insert returns nothing', async () => {
    const budget = aBudget();

    expect(await repositoryOver([]).insert(budget)).toBe(budget);
  });

  it('answers zero for an aggregate that came back with no row', async () => {
    expect(await repositoryOver({ rows: [] }).spentOf(aBudget(), { start: AT, end: AT })).toBe(0n);
  });

  it('reads the alerts of a budget that is gone in dollars', async () => {
    const alert = {
      id: 'a1',
      budgetId: 'gone',
      userId: 'auth|alice',
      periodStart: AT,
      threshold: 50,
      spent: '5.000000000',
      limitValue: '10.000000000',
      createdAt: AT,
      seenAt: AT,
    };

    const [read] = await repositoryOver([alert], []).alertsOf('auth|alice', null, 10);
    expect(read).toMatchObject({ spent: 5n * DOLLAR, limit: 10n * DOLLAR, seenAt: AT });

    expect(
      await repositoryOver(undefined, [alert], []).markSeen('auth|alice', 'a1', AT),
    ).toMatchObject({ id: 'a1', spent: 5n * DOLLAR });
  });
});
