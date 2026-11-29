import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleBudgetRepository } from '@adapter/outbound/persistence/usage/drizzle-budget.repository';
import { DrizzleUsageRepository } from '@adapter/outbound/persistence/usage/drizzle-usage.repository';
import type { BudgetAlert } from '@application/usage';
import type { Period } from '@domain/usage';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { aBudget, DOLLAR } from '../../../../../support/usage/budget-fixtures';
import { aTurn, usd } from '../../../../../support/usage/usage-fixtures';
import { clearUsage } from '../../../../../support/usage-integration-db';

const ALICE = 'auth|alice';
const BOB = 'auth|bob';

/** 29 November 2026, UTC — the period every spend here is summed over. */
const DAY: Period = {
  start: new Date('2026-11-29T00:00:00.000Z'),
  end: new Date('2026-11-30T00:00:00.000Z'),
};

const at = (iso: string): Date => new Date(iso);

/** An alert of [budgetId], crossed at [threshold] % in the period of {@link DAY}. */
function anAlert(id: string, overrides: Partial<BudgetAlert> = {}): BudgetAlert {
  return {
    id,
    budgetId: 'b1',
    userId: ALICE,
    periodStart: DAY.start,
    threshold: 50,
    spent: 5n * DOLLAR,
    limit: 10n * DOLLAR,
    createdAt: at('2026-11-29T12:00:00.000Z'),
    seenAt: null,
    ...overrides,
  };
}

/**
 * The budgets and their alerts against a real PostgreSQL 18 (plan 16, B-24, B-25): the round trip
 * of the exact limits, the one live budget per scope, the spend summed by segment of folder, the
 * alert kept once whoever crosses it (S-99) and the seen of the owner on every device (S-109).
 */
describe('DrizzleBudgetRepository — plan 16, B-24, B-25', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let budgets: DrizzleBudgetRepository;
  let usage: DrizzleUsageRepository;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    budgets = new DrizzleBudgetRepository(aPersistenceContext(connection.db));
    usage = new DrizzleUsageRepository(aPersistenceContext(connection.db));
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  afterEach(async () => {
    await connection.db.execute(sql`TRUNCATE TABLE usage_budgets CASCADE`);
    await clearUsage(connection.db);
  });

  describe('the budgets', () => {
    it('reads back the exact limit of a dollar and of a token budget, deleted or not', async () => {
      const dollars = aBudget({ id: 'b1', limit: 12_345_678_901n, thresholds: [25, 100] });
      const tokens = aBudget({
        id: 'b2',
        scope: 'folder',
        folder: '/srv/app',
        period: 'month',
        unit: 'tokens',
        limit: 1_000_000n,
        mode: 'block',
        push: true,
        deletedAt: at('2026-11-29T13:00:00.000Z'),
      });

      expect(await budgets.insert(dollars)).toEqual(dollars);
      await budgets.insert(tokens);

      expect(await budgets.find('b1')).toEqual(dollars);
      expect(await budgets.find('b2')).toEqual(tokens);
      expect(await budgets.find('nobody')).toBeNull();
    });

    it('lists only the live budgets of their owner, oldest first', async () => {
      await budgets.insert(aBudget({ id: 'late', createdAt: at('2026-11-29T12:00:00.000Z') }));
      await budgets.insert(
        aBudget({ id: 'early', period: 'month', createdAt: at('2026-11-01T00:00:00.000Z') }),
      );
      await budgets.insert(
        aBudget({ id: 'gone', scope: 'folder', folder: '/srv', deletedAt: DAY.start }),
      );
      await budgets.insert(aBudget({ id: 'bobs', userId: BOB }));

      expect((await budgets.live(ALICE)).map((budget) => budget.id)).toEqual(['early', 'late']);
      expect((await budgets.live(BOB)).map((budget) => budget.id)).toEqual(['bobs']);
      expect(await budgets.live('auth|nobody')).toEqual([]);
    });

    it('finds the live budget of a scope, never a deleted one nor another folder — S-95', async () => {
      await budgets.insert(aBudget({ id: 'gone', deletedAt: DAY.start }));
      await budgets.insert(aBudget({ id: 'day' }));
      await budgets.insert(aBudget({ id: 'folder', scope: 'folder', folder: '/a' }));
      const scope = { userId: ALICE, scope: 'user', folder: null, period: 'day' } as const;

      expect((await budgets.liveOfScope(scope))?.id).toBe('day');
      expect((await budgets.liveOfScope({ ...scope, period: 'month' }))?.id).toBeUndefined();
      expect((await budgets.liveOfScope({ ...scope, scope: 'folder', folder: '/a' }))?.id).toBe(
        'folder',
      );
      expect(await budgets.liveOfScope({ ...scope, scope: 'folder', folder: '/b' })).toBeNull();
      expect(await budgets.liveOfScope({ ...scope, userId: BOB })).toBeNull();
    });

    it('keeps one live budget per scope and period, and frees the scope once it is deleted — S-95, S-97', async () => {
      await budgets.insert(aBudget({ id: 'first' }));

      await expect(budgets.insert(aBudget({ id: 'second' }))).rejects.toThrow();

      await budgets.update(aBudget({ id: 'first', deletedAt: DAY.start }));
      await expect(budgets.insert(aBudget({ id: 'second' }))).resolves.toMatchObject({
        id: 'second',
      });
    });

    it('changes what may change, soft-deletes, and answers the given budget for an unknown id', async () => {
      const budget = await budgets.insert(aBudget());
      const changed = {
        ...budget,
        unit: 'tokens' as const,
        limit: 500n,
        thresholds: [90],
        mode: 'block' as const,
        push: true,
        updatedAt: at('2026-11-29T14:00:00.000Z'),
      };

      expect(await budgets.update(changed)).toEqual(changed);
      const deleted = { ...changed, deletedAt: at('2026-11-29T15:00:00.000Z') };
      expect(await budgets.update(deleted)).toEqual(deleted);
      expect(await budgets.live(ALICE)).toEqual([]);

      const unknown = aBudget({ id: 'unknown' });
      expect(await budgets.update(unknown)).toBe(unknown);
      expect(await budgets.find('unknown')).toBeNull();
    });

    it('names each owner of a live blocking budget once', async () => {
      await budgets.insert(aBudget({ id: 'a1', mode: 'block' }));
      await budgets.insert(
        aBudget({ id: 'a2', scope: 'folder', folder: '/a', period: 'month', mode: 'block' }),
      );
      await budgets.insert(aBudget({ id: 'bob', userId: BOB, mode: 'notify' }));
      await budgets.insert(
        aBudget({ id: 'carol', userId: 'auth|carol', mode: 'block', deletedAt: DAY.start }),
      );

      expect(await budgets.blockingOwners()).toEqual([ALICE]);
    });
  });

  describe('what a budget spent', () => {
    /** Turns of Alice, and one of Bob's, around and inside {@link DAY}, in three folders. */
    async function recordTurns(): Promise<void> {
      const turns = [
        aTurn({ turnId: 'in-root', workspacePath: '/a', cost: usd('1.25') }),
        aTurn({ turnId: 'in-sub', workspacePath: '/a/b', cost: usd('2.000000001') }),
        aTurn({ turnId: 'in-sibling', workspacePath: '/ab', cost: usd('4') }),
        aTurn({ turnId: 'unknown-cost', workspacePath: '/a', cost: null }),
        aTurn({ turnId: 'first-instant', workspacePath: '/a', completedAt: DAY.start }),
        aTurn({ turnId: 'day-before', completedAt: at('2026-11-28T23:59:59.999Z') }),
        aTurn({ turnId: 'day-after', completedAt: DAY.end }),
        aTurn({ turnId: 'bobs', userId: BOB, cost: usd('100') }),
      ];
      for (const turn of turns) {
        await usage.record(turn);
      }
    }

    it('sums the dollars of known cost in the period, from its first instant to before its end', async () => {
      await recordTurns();

      // 1.25 + 2.000000001 + 4 + 0.5 (the first instant): no unknown cost, nothing outside the day.
      expect(await budgets.spentOf(aBudget(), DAY)).toBe(7_750_000_001n);
    });

    it('sums a folder budget over the folder and its subfolders, never a sibling — S-90', async () => {
      await recordTurns();

      const folder = aBudget({ scope: 'folder', folder: '/a' });
      expect(await budgets.spentOf(folder, DAY)).toBe(3_750_000_001n);
      expect(await budgets.spentOf({ ...folder, folder: '/a/b' }, DAY)).toBe(2_000_000_001n);
    });

    it('counts every token of every model, of known cost or not, but not reasoning — S-92', async () => {
      await usage.record(
        aTurn({
          turnId: 'two-models',
          workspacePath: '/a/b',
          models: [
            {
              model: 'opus',
              canonicalModel: 'claude-opus-5',
              tokens: {
                inputTokens: 1,
                outputTokens: 20,
                cacheReadTokens: 300,
                cacheWriteTokens: 4_000,
                reasoningTokens: 50_000,
              },
              cost: null,
              priceBasis: null,
            },
            {
              model: 'haiku',
              canonicalModel: 'claude-haiku-4-5',
              tokens: { outputTokens: 5 },
              cost: null,
              priceBasis: null,
            },
          ],
          cost: null,
          costBasis: 'baselineUnknown',
        }),
      );
      await usage.record(aTurn({ turnId: 'sibling', workspacePath: '/ab' }));

      const tokens = aBudget({ unit: 'tokens', limit: 10_000n });
      expect(await budgets.spentOf(tokens, DAY)).toBe(4_356n);
      expect(await budgets.spentOf({ ...tokens, scope: 'folder', folder: '/a' }, DAY)).toBe(4_326n);
    });

    it('answers zero for a period with nothing in it', async () => {
      expect(await budgets.spentOf(aBudget(), DAY)).toBe(0n);
      expect(await budgets.spentOf(aBudget({ unit: 'tokens' }), DAY)).toBe(0n);
    });
  });

  describe('the alerts', () => {
    it('keeps an alert with its amounts in the units of its budget, and answers nothing for none', async () => {
      await budgets.insert(aBudget());
      await budgets.insert(aBudget({ id: 'tokens', period: 'month', unit: 'tokens' }));

      expect(await budgets.insertAlerts([])).toEqual([]);
      const kept = await budgets.insertAlerts([
        anAlert('a1', { spent: 5_000_000_001n }),
        anAlert('a2', { budgetId: 'tokens', spent: 1_234n, limit: 2_000n }),
      ]);

      expect(kept).toEqual(
        expect.arrayContaining([
          anAlert('a1', { spent: 5_000_000_001n }),
          anAlert('a2', { budgetId: 'tokens', spent: 1_234n, limit: 2_000n }),
        ]),
      );
    });

    it('keeps the same threshold of the same period once, and another period again — S-99', async () => {
      await budgets.insert(aBudget());

      expect(await budgets.insertAlerts([anAlert('a1')])).toHaveLength(1);
      expect(await budgets.insertAlerts([anAlert('a2'), anAlert('a3', { threshold: 80 })])).toEqual(
        [anAlert('a3', { threshold: 80 })],
      );
      expect(await budgets.insertAlerts([anAlert('a4', { periodStart: DAY.end })])).toHaveLength(1);
    });

    it('keeps one alert when two sessions cross the same threshold at the same instant — S-99', async () => {
      await budgets.insert(aBudget());

      const [first, second] = await Promise.all([
        budgets.insertAlerts([anAlert('from-one')]),
        budgets.insertAlerts([anAlert('from-other')]),
      ]);

      expect([...(first ?? []), ...(second ?? [])]).toHaveLength(1);
      expect(await budgets.alertsOf(ALICE, null, 10)).toHaveLength(1);
    });

    it('lists the alerts of their owner, newest first, since an instant, at most a page', async () => {
      await budgets.insert(aBudget());
      await budgets.insert(aBudget({ id: 'bobs', userId: BOB }));
      await budgets.insertAlerts([
        anAlert('old', { threshold: 50, createdAt: at('2026-11-29T10:00:00.000Z') }),
        anAlert('mid', { threshold: 80, createdAt: at('2026-11-29T11:00:00.000Z') }),
        anAlert('new', { threshold: 100, createdAt: at('2026-11-29T12:00:00.000Z') }),
        anAlert('bobs', { budgetId: 'bobs', userId: BOB }),
      ]);

      const ids = (alerts: readonly BudgetAlert[]): string[] => alerts.map((alert) => alert.id);
      expect(ids(await budgets.alertsOf(ALICE, null, 10))).toEqual(['new', 'mid', 'old']);
      expect(ids(await budgets.alertsOf(ALICE, at('2026-11-29T11:00:00.000Z'), 10))).toEqual([
        'new',
        'mid',
      ]);
      expect(ids(await budgets.alertsOf(ALICE, null, 1))).toEqual(['new']);
      expect(ids(await budgets.alertsOf(BOB, null, 10))).toEqual(['bobs']);
    });

    it('marks an alert seen once, for its owner alone — S-109', async () => {
      await budgets.insert(aBudget());
      await budgets.insertAlerts([anAlert('a1')]);
      const first = at('2026-11-29T13:00:00.000Z');

      expect(await budgets.markSeen(ALICE, 'a1', first)).toEqual(anAlert('a1', { seenAt: first }));
      expect(await budgets.markSeen(ALICE, 'a1', at('2026-11-29T18:00:00.000Z'))).toEqual(
        anAlert('a1', { seenAt: first }),
      );
      expect(await budgets.markSeen(BOB, 'a1', first)).toBeNull();
      expect(await budgets.markSeen(ALICE, 'nothing', first)).toBeNull();
      expect((await budgets.alertsOf(ALICE, null, 10))[0]?.seenAt).toEqual(first);
    });
  });
});
