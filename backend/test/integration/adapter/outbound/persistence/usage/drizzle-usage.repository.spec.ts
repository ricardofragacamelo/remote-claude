import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
  DrizzleUsageRepository,
  EXPORT_PAGE_ROWS,
} from '@adapter/outbound/persistence/usage/drizzle-usage.repository';
import { BREAKDOWN_DIMENSIONS, BREAKDOWN_SORTS } from '@application/usage';
import type {
  BreakdownAfter,
  BreakdownRequest,
  BreakdownRow,
  BreakdownSort,
  ExportRow,
  UsageScope,
} from '@application/usage';
import { UsdAmount } from '@domain/usage';
import type { TokenCounts, UsageTurn, UsageTurnModel } from '@domain/usage';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { aTurn, usd } from '../../../../../support/usage/usage-fixtures';
import {
  aUsageScope,
  clearUsage,
  countUsageRows,
  insertBulkTurns,
} from '../../../../../support/usage-integration-db';

const ALICE = 'auth|alice';
const BOB = 'auth|bob';
const NOW = new Date('2026-11-30T00:00:00.000Z');

/** One model of a turn, with every field but the counts and the cost defaulted. */
function aModel(model: string, tokens: TokenCounts, cost: string | null): UsageTurnModel {
  return {
    model,
    canonicalModel: `claude-${model}`,
    tokens,
    cost: cost === null ? null : usd(cost),
    priceBasis: cost === null ? null : 'list',
  };
}

/** A turn of [cost] dollars, its one model `opus` costing the same. */
function costing(turnId: string, cost: string, overrides: Partial<UsageTurn> = {}): UsageTurn {
  return aTurn({
    turnId,
    cost: usd(cost),
    models: [aModel('opus', { inputTokens: 10, outputTokens: 20 }, cost)],
    ...overrides,
  });
}

/** A turn whose cost nobody knows — a fork of a conversation begun elsewhere (S-46). */
function unknownCost(turnId: string, overrides: Partial<UsageTurn> = {}): UsageTurn {
  return aTurn({
    turnId,
    cost: null,
    costBasis: 'baselineUnknown',
    models: [aModel('opus', { inputTokens: 100 }, null)],
    ...overrides,
  });
}

function at(iso: string): Date {
  return new Date(iso);
}

async function collect<T>(rows: AsyncIterable<T>): Promise<T[]> {
  const all: T[] = [];
  for await (const row of rows) {
    all.push(row);
  }
  return all;
}

function compareText(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** How two rows of a breakdown compare by [sort], then by key — the order the query promises. */
function compareRows(a: BreakdownRow, b: BreakdownRow, sort: BreakdownSort): number {
  const byValue =
    sort === 'name'
      ? compareText(String(a.sortValue), String(b.sortValue))
      : Math.sign(Number(a.sortValue) - Number(b.sortValue));
  return byValue === 0 ? compareText(a.key, b.key) : byValue;
}

/** The sums of the rows of an export: every category of token, and the costs that are known. */
function sumOf(rows: readonly ExportRow[]): { tokens: Record<string, number>; cost: string } {
  const tokens: Record<string, number> = {};
  let cost = UsdAmount.ZERO;
  for (const row of rows) {
    for (const [name, value] of Object.entries(row.tokens) as [string, number][]) {
      tokens[name] = (tokens[name] ?? 0) + value;
    }
    cost = cost.plus(row.cost ?? UsdAmount.ZERO);
  }
  return { tokens, cost: cost.toDecimal() };
}

/**
 * The usage tables read and written against a real PostgreSQL 18 (plan 16, B-08, B-09): the
 * idempotent write, the transaction, the exact money, the concurrency, and every read scoped by the
 * user it is given.
 */
describe('DrizzleUsageRepository — plan 16, B-08, B-09', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let clock: FixedClock;
  let repository: DrizzleUsageRepository;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  afterEach(async () => {
    await clearUsage(connection.db);
  });

  function fresh(): DrizzleUsageRepository {
    clock = new FixedClock(NOW);
    repository = new DrizzleUsageRepository(aPersistenceContext(connection.db, { clock }));
    return repository;
  }

  async function record(...turns: UsageTurn[]): Promise<void> {
    for (const turn of turns) {
      await repository.record(turn);
    }
  }

  describe('record', () => {
    it('writes a turn delivered twice once, and says the second was not written — S-27', async () => {
      fresh();
      const turn = costing('turn-twice', '0.5');

      expect(await repository.record(turn)).toBe(true);
      expect(await repository.record(turn)).toBe(false);

      expect(await countUsageRows(connection.db, 'usage_turns')).toBe(1);
      expect(await countUsageRows(connection.db, 'usage_turn_models')).toBe(1);
    });

    it('undoes the turn when one of its models cannot be written — S-30', async () => {
      fresh();
      const broken = aTurn({
        turnId: 'turn-broken',
        models: [aModel('opus', { inputTokens: -5 }, '0.1')],
      });

      await expect(repository.record(broken)).rejects.toThrow();

      expect(await countUsageRows(connection.db, 'usage_turns', 'turn-broken')).toBe(0);
      expect(await countUsageRows(connection.db, 'usage_turn_models', 'turn-broken')).toBe(0);
    });

    it('writes a turn that used no model at all', async () => {
      fresh();

      expect(await repository.record(aTurn({ turnId: 'turn-bare', models: [] }))).toBe(true);
      expect(await countUsageRows(connection.db, 'usage_turns', 'turn-bare')).toBe(1);
    });

    it('keeps the smallest and the largest amount exactly, to the nano-dollar — S-31', async () => {
      fresh();
      await record(
        costing('turn-tiny', '0.000000001'),
        costing('turn-huge', '99999.999999999', { completedAt: at('2026-11-29T13:00:00.000Z') }),
      );

      const turns = await repository.turns(
        { kind: 'session', sessionId: 'session-1' },
        ALICE,
        null,
        10,
      );
      expect(turns.map((turn) => turn.cost?.toDecimal())).toEqual([
        '99999.999999999',
        '0.000000001',
      ]);
      expect(turns.map((turn) => turn.models[0]?.cost?.toDecimal())).toEqual([
        '99999.999999999',
        '0.000000001',
      ]);
      expect((await repository.totals(aUsageScope())).cost.toDecimal()).toBe('100000.000000000');
    });

    it('keeps two turns of two sessions of the same user written together — S-28', async () => {
      fresh();

      await Promise.all([
        repository.record(costing('turn-a', '0.25', { sessionId: 'session-a' })),
        repository.record(costing('turn-b', '0.75', { sessionId: 'session-b' })),
      ]);

      const day = aUsageScope({
        from: at('2026-11-29T00:00:00.000Z'),
        to: at('2026-11-30T00:00:00.000Z'),
      });
      const totals = await repository.totals(day);
      expect(totals.turns).toBe(2);
      expect(totals.cost.toDecimal()).toBe('1.000000000');
    });

    it('takes a burst of ten sessions writing at once, with no deadlock and nothing lost — S-29', async () => {
      fresh();
      const burst = Array.from({ length: 50 }, (_, index) =>
        costing(`turn-burst-${String(index)}`, '0.01', {
          sessionId: `session-${String(index % 10)}`,
        }),
      );

      const written = await Promise.all(burst.map((turn) => repository.record(turn)));

      expect(written.every(Boolean)).toBe(true);
      expect(await countUsageRows(connection.db, 'usage_turns')).toBe(50);
      expect((await repository.totals(aUsageScope())).turns).toBe(50);
    });
  });

  describe('totals', () => {
    it('counts a turn of unknown cost in the turns, never in the cost — S-46', async () => {
      fresh();
      await record(costing('turn-known', '0.5'), unknownCost('turn-unknown'));

      const totals = await repository.totals(aUsageScope());

      expect(totals).toMatchObject({ turns: 2, knownCostTurns: 1 });
      expect(totals.tokens).toEqual({ inputTokens: 110, outputTokens: 20 });
      expect(totals.cost.toDecimal()).toBe('0.500000000');
    });

    it('sums only the share of the models filtered on', async () => {
      fresh();
      await record(
        aTurn({
          turnId: 'turn-two-models',
          cost: usd('0.5'),
          models: [
            aModel('opus', { outputTokens: 30 }, '0.3'),
            aModel('haiku', { outputTokens: 5 }, '0.2'),
          ],
        }),
        aTurn({
          turnId: 'turn-haiku',
          cost: usd('0.2'),
          models: [aModel('haiku', { outputTokens: 5 }, '0.2')],
        }),
      );

      const opus = await repository.totals(aUsageScope({ models: ['opus'] }));

      expect(opus).toMatchObject({ turns: 1, tokens: { outputTokens: 30 } });
      expect(opus.cost.toDecimal()).toBe('0.300000000');
    });

    it('filters a folder by segment: `/a` covers `/a/b`, never `/ab` nor a wildcard', async () => {
      fresh();
      await record(
        costing('turn-a', '1', { workspacePath: '/a' }),
        costing('turn-ab-child', '2', { workspacePath: '/a/b' }),
        costing('turn-ab', '4', { workspacePath: '/ab' }),
        costing('turn-underscore', '8', { workspacePath: '/a_b' }),
        costing('turn-x', '16', { workspacePath: '/axb' }),
      );

      expect((await repository.totals(aUsageScope({ folder: '/a' }))).turns).toBe(2);
      expect((await repository.totals(aUsageScope({ folder: '/a/' }))).turns).toBe(1);
      expect((await repository.totals(aUsageScope({ folder: '/a_b' }))).turns).toBe(1);
    });

    it('sees only the turns recorded up to the snapshot', async () => {
      fresh();
      await record(costing('turn-before', '0.5'));
      const snapshot = clock.now();
      clock.advance(60_000);
      await record(costing('turn-after', '0.5'));

      expect((await repository.totals(aUsageScope({ recordedUpTo: snapshot }))).turns).toBe(1);
      expect((await repository.totals(aUsageScope())).turns).toBe(2);
    });

    it('answers zeros for a period with no turn', async () => {
      fresh();

      const totals = await repository.totals(aUsageScope());

      expect(totals).toMatchObject({ turns: 0, knownCostTurns: 0, tokens: {} });
      expect(totals.cost.isZero()).toBe(true);
    });
  });

  describe('series', () => {
    it('puts 23:59 and 00:01 of São Paulo in two days, which UTC would join — S-33', async () => {
      fresh();
      await record(
        costing('turn-late', '0.1', { completedAt: at('2026-11-11T02:59:00.000Z') }),
        costing('turn-early', '0.1', { completedAt: at('2026-11-11T03:01:00.000Z') }),
      );

      const local = await repository.series(aUsageScope(), 'America/Sao_Paulo', 'day');
      const utc = await repository.series(aUsageScope(), 'UTC', 'day');

      expect(local.buckets.map((bucket) => [bucket.bucket, bucket.totals.turns])).toEqual([
        ['2026-11-10', 1],
        ['2026-11-11', 1],
      ]);
      expect(utc.buckets.map((bucket) => [bucket.bucket, bucket.totals.turns])).toEqual([
        ['2026-11-11', 2],
      ]);
    });

    it('cuts a cell per model and counts a turn of two models once in its bucket — S-35', async () => {
      fresh();
      await record(
        aTurn({
          turnId: 'turn-both',
          cost: usd('0.4'),
          completedAt: at('2026-11-05T10:00:00.000Z'),
          models: [
            aModel('opus', { inputTokens: 10, outputTokens: 10 }, '0.3'),
            aModel('haiku', { inputTokens: 5 }, '0.1'),
          ],
        }),
        aTurn({
          turnId: 'turn-haiku',
          cost: usd('0.1'),
          completedAt: at('2026-11-05T11:00:00.000Z'),
          models: [aModel('haiku', { inputTokens: 5 }, '0.1')],
        }),
      );

      const series = await repository.series(aUsageScope(), 'UTC', 'day');

      expect(series.cells.map((cell) => [cell.model, cell.totals.turns]).sort()).toEqual([
        ['haiku', 2],
        ['opus', 1],
      ]);
      expect(series.buckets).toHaveLength(1);
      expect(series.buckets[0]?.totals).toMatchObject({
        turns: 2,
        tokens: { inputTokens: 20, outputTokens: 10 },
      });
      expect(series.buckets[0]?.totals.cost.toDecimal()).toBe('0.500000000');
    });

    it('cuts weeks from Monday and months from the first day', async () => {
      fresh();
      await record(costing('turn-sunday', '0.1', { completedAt: at('2026-11-29T12:00:00.000Z') }));

      const week = await repository.series(aUsageScope(), 'UTC', 'week');
      const month = await repository.series(aUsageScope(), 'UTC', 'month');

      expect(week.buckets.map((bucket) => bucket.bucket)).toEqual(['2026-11-23']);
      expect(month.buckets.map((bucket) => bucket.bucket)).toEqual(['2026-11-01']);
    });
  });

  describe('breakdown', () => {
    const request = (overrides: Partial<BreakdownRequest> = {}): BreakdownRequest => ({
      dimension: 'folder',
      sort: 'cost',
      order: 'desc',
      search: null,
      after: null,
      limit: 50,
      ...overrides,
    });

    /** Four folders, with ties on the turns, a ratio of cache, and a cost nobody knows. */
    async function fourFolders(): Promise<void> {
      await record(
        costing('alpha-1', '0.5', {
          workspacePath: '/w/alpha',
          sessionId: 'session-alpha',
          conversationId: 'conv-alpha',
          completedAt: at('2026-11-10T10:00:00.000Z'),
        }),
        costing('alpha-2', '0.5', {
          workspacePath: '/w/alpha',
          sessionId: 'session-alpha',
          conversationId: 'conv-alpha',
          completedAt: at('2026-11-10T11:00:00.000Z'),
        }),
        aTurn({
          turnId: 'beta-1',
          workspacePath: '/w/beta',
          sessionId: 'session-beta',
          conversationId: 'conv-beta',
          cost: usd('0.1'),
          completedAt: at('2026-11-11T10:00:00.000Z'),
          models: [
            aModel('opus', { inputTokens: 30, outputTokens: 5, cacheWriteTokens: 7 }, '0.1'),
          ],
        }),
        aTurn({
          turnId: 'beta-2',
          workspacePath: '/w/beta',
          sessionId: 'session-beta',
          conversationId: 'conv-beta',
          cost: usd('0.1'),
          completedAt: at('2026-11-11T11:00:00.000Z'),
          models: [aModel('opus', { inputTokens: 30, outputTokens: 5 }, '0.1')],
        }),
        aTurn({
          turnId: 'gamma-1',
          workspacePath: '/w/gamma',
          sessionId: 'session-gamma',
          conversationId: 'conv-gamma',
          cost: usd('0.2'),
          completedAt: at('2026-11-12T10:00:00.000Z'),
          models: [
            aModel('haiku', { inputTokens: 1, outputTokens: 1, cacheReadTokens: 100 }, '0.2'),
          ],
        }),
        unknownCost('delta-1', {
          workspacePath: '/w/delta',
          sessionId: 'session-delta',
          conversationId: 'conv-delta',
          completedAt: at('2026-11-13T10:00:00.000Z'),
        }),
      );
    }

    /** Every key of the breakdown, one page of one row at a time, following `after`. */
    async function pageThrough(scope: UsageScope, asked: BreakdownRequest): Promise<string[]> {
      const keys: string[] = [];
      let after: BreakdownAfter | null = null;
      for (;;) {
        const rows: readonly BreakdownRow[] = await repository.breakdown(scope, {
          ...asked,
          after,
          limit: 1,
        });
        const first = rows[0];
        if (first === undefined) {
          return keys;
        }
        keys.push(first.key);
        after = { value: first.sortValue, key: first.key };
      }
    }

    it.each(BREAKDOWN_DIMENSIONS)('groups by %s — S-38', async (dimension) => {
      fresh();
      await fourFolders();

      const rows = await repository.breakdown(
        aUsageScope(),
        request({ dimension, sort: 'name', order: 'asc' }),
      );
      const expected = {
        folder: ['/w/alpha', '/w/beta', '/w/delta', '/w/gamma'],
        session: ['session-alpha', 'session-beta', 'session-delta', 'session-gamma'],
        conversation: [
          'claude:conv-alpha',
          'claude:conv-beta',
          'claude:conv-delta',
          'claude:conv-gamma',
        ],
        model: ['haiku', 'opus'],
      }[dimension];

      expect(rows.map((row) => row.key)).toEqual(expected);
    });

    it('carries what each dimension names, and the main model of a session — S-38', async () => {
      fresh();
      await fourFolders();

      const [session] = await repository.breakdown(
        aUsageScope(),
        request({ dimension: 'session', search: 'alpha' }),
      );
      const [conversation] = await repository.breakdown(
        aUsageScope(),
        request({ dimension: 'conversation', search: 'conv-gamma' }),
      );

      expect(session).toMatchObject({
        key: 'session-alpha',
        folder: '/w/alpha',
        sessionId: 'session-alpha',
        engine: 'claude',
        conversationId: 'conv-alpha',
        model: 'opus',
        startedAt: at('2026-11-10T10:00:00.000Z'),
        lastActivityAt: at('2026-11-10T11:00:00.000Z'),
        totals: { turns: 2, knownCostTurns: 2 },
      });
      expect(conversation).toMatchObject({
        key: 'claude:conv-gamma',
        sessionId: null,
        engine: 'claude',
        conversationId: 'conv-gamma',
        model: 'haiku',
      });
    });

    it.each(BREAKDOWN_SORTS.flatMap((sort) => [[sort, 'asc'] as const, [sort, 'desc'] as const]))(
      'sorts by %s %s, ties broken by the key, and pages without skipping — S-38',
      async (sort, order) => {
        fresh();
        await fourFolders();
        const asked = request({ sort, order });

        const rows = await repository.breakdown(aUsageScope(), asked);
        const signs = rows
          .slice(1)
          .map((row, index) => compareRows(rows[index] as BreakdownRow, row, sort));

        expect(rows).toHaveLength(4);
        expect(signs).toEqual([0, 0, 0].map(() => (order === 'asc' ? -1 : 1)));
        expect(await pageThrough(aUsageScope(), asked)).toEqual(rows.map((row) => row.key));
      },
    );

    it('answers the sort values a cursor compares to: -1 where a ratio has none', async () => {
      fresh();
      await fourFolders();

      const average = await repository.breakdown(
        aUsageScope(),
        request({ sort: 'averageCost', order: 'asc' }),
      );
      const hit = await repository.breakdown(
        aUsageScope(),
        request({ sort: 'cacheHit', order: 'desc' }),
      );

      expect(average[0]).toMatchObject({ key: '/w/delta', sortValue: '-1' });
      expect(hit[0]?.key).toBe('/w/gamma');
    });

    it('answers one row more than the limit when there is a next page', async () => {
      fresh();
      await fourFolders();

      expect(await repository.breakdown(aUsageScope(), request({ limit: 2 }))).toHaveLength(3);
      expect(await repository.breakdown(aUsageScope(), request({ limit: 4 }))).toHaveLength(4);
    });

    it('pages a frozen snapshot while turns are written between pages — S-39', async () => {
      fresh();
      await fourFolders();
      const snapshot = aUsageScope({ recordedUpTo: clock.now() });
      const asked = request({ sort: 'cost', order: 'desc', limit: 2 });

      const first = await repository.breakdown(snapshot, asked);
      clock.advance(60_000);
      await record(
        costing('late-new', '9', { workspacePath: '/w/new' }),
        costing('late-gamma', '9', { workspacePath: '/w/gamma' }),
      );
      const last = first[1] as BreakdownRow;
      const second = await repository.breakdown(snapshot, {
        ...asked,
        after: { value: last.sortValue, key: last.key },
      });

      const keys = [...first.slice(0, 2), ...second].map((row) => row.key);
      expect(keys).toEqual(['/w/alpha', '/w/gamma', '/w/beta', '/w/delta']);
      expect(await repository.breakdown(aUsageScope(), request())).toHaveLength(5);
    });

    it('searches the name of the row, by dimension', async () => {
      fresh();
      await fourFolders();

      const folders = await repository.breakdown(aUsageScope(), request({ search: 'alp' }));
      const sessions = await repository.breakdown(
        aUsageScope(),
        request({ dimension: 'session', search: '/w/bet' }),
      );
      const models = await repository.breakdown(
        aUsageScope(),
        request({ dimension: 'model', search: 'HAI' }),
      );

      expect(folders.map((row) => row.key)).toEqual(['/w/alpha']);
      expect(sessions.map((row) => row.key)).toEqual(['session-beta']);
      expect(models.map((row) => row.key)).toEqual(['haiku']);
    });

    it('answers the same twice for the same question — S-47', async () => {
      fresh();
      await fourFolders();

      expect(await repository.breakdown(aUsageScope(), request())).toEqual(
        await repository.breakdown(aUsageScope(), request()),
      );
      expect(await repository.totals(aUsageScope())).toEqual(
        await repository.totals(aUsageScope()),
      );
    });
  });

  describe('scoped by the user it is given — S-40, S-42', () => {
    async function twoUsers(): Promise<void> {
      await record(
        costing('alice-1', '1', {
          userId: ALICE,
          workspacePath: '/alice',
          sessionId: 's-alice',
          conversationId: 'c-alice',
        }),
        aTurn({
          turnId: 'bob-1',
          userId: BOB,
          workspacePath: '/bob',
          sessionId: 's-bob',
          conversationId: 'c-bob',
          cost: usd('2'),
          models: [aModel('haiku', { inputTokens: 3 }, '2')],
        }),
      );
    }

    it('gives B nothing of A, in any read', async () => {
      fresh();
      await twoUsers();
      const bob = aUsageScope({ userId: BOB });

      const totals = await repository.totals(bob);
      const series = await repository.series(bob, 'UTC', 'day');
      const facets = await repository.facets(bob);

      expect(totals.cost.toDecimal()).toBe('2.000000000');
      expect(series.cells.map((cell) => cell.model)).toEqual(['haiku']);
      expect(facets).toEqual({ models: ['haiku'], folders: ['/bob'] });
      expect(await repository.exportCount(bob, 'turn', 'UTC')).toBe(1);
      for (const dimension of BREAKDOWN_DIMENSIONS) {
        const rows = await repository.breakdown(bob, {
          dimension,
          sort: 'name',
          order: 'asc',
          search: null,
          after: null,
          limit: 50,
        });
        expect(rows.map((row) => row.key).join(' '), dimension).not.toMatch(/alice|opus/);
      }
    });

    it('answers B nothing for a folder only A used', async () => {
      fresh();
      await twoUsers();
      const bobInAlice = aUsageScope({ userId: BOB, folder: '/alice' });

      expect((await repository.totals(bobInAlice)).turns).toBe(0);
      expect(await repository.exportCount(bobInAlice, 'day', 'UTC')).toBe(0);
      expect(
        await repository.breakdown(bobInAlice, {
          dimension: 'folder',
          sort: 'cost',
          order: 'desc',
          search: null,
          after: null,
          limit: 50,
        }),
      ).toEqual([]);
      expect((await repository.series(bobInAlice, 'UTC', 'day')).buckets).toEqual([]);
    });

    it('lists the facets of a model filter as the models of the period, folders unfiltered', async () => {
      fresh();
      await twoUsers();

      expect(await repository.facets(aUsageScope({ models: ['opus'] }))).toEqual({
        models: ['opus'],
        folders: ['/alice'],
      });
    });
  });

  describe('a session or a conversation', () => {
    async function threeTurns(): Promise<void> {
      await record(
        costing('t-1', '0.1', {
          completedAt: at('2026-11-20T10:00:00.000Z'),
          workspacePath: '/a',
          engineBaseline: { v: 1, n: 1 },
        }),
        aTurn({
          turnId: 't-2',
          completedAt: at('2026-11-20T11:00:00.000Z'),
          workspacePath: '/b',
          engineBaseline: { v: 1, n: 2 },
          cost: usd('0.3'),
          models: [
            aModel('opus', { inputTokens: 1 }, '0.2'),
            aModel('haiku', { inputTokens: 2 }, '0.1'),
          ],
        }),
        aTurn({
          turnId: 't-3',
          completedAt: at('2026-11-20T12:00:00.000Z'),
          workspacePath: '/b',
          engineBaseline: null,
          models: [],
        }),
        costing('t-bob', '1', {
          userId: BOB,
          sessionId: 'session-bob',
          completedAt: at('2026-11-20T09:00:00.000Z'),
        }),
      );
    }

    it('says whose turns a session or a conversation has', async () => {
      fresh();
      await threeTurns();

      expect(await repository.ownersOf({ kind: 'session', sessionId: 'session-1' })).toEqual([
        ALICE,
      ]);
      expect(
        await repository.ownersOf({
          kind: 'conversation',
          engine: 'claude',
          conversationId: 'conv-1',
        }),
      ).toEqual([ALICE, BOB]);
      expect(await repository.ownersOf({ kind: 'session', sessionId: 'nobody' })).toEqual([]);
    });

    it('sums what spans the turns of the user, and nothing of somebody else', async () => {
      fresh();
      await threeTurns();

      const session = await repository.subject({ kind: 'session', sessionId: 'session-1' }, ALICE);
      const conversation = await repository.subject(
        { kind: 'conversation', engine: 'claude', conversationId: 'conv-1' },
        ALICE,
      );

      expect(session).toMatchObject({
        sessionId: 'session-1',
        engine: 'claude',
        conversationId: 'conv-1',
        folders: ['/a', '/b'],
        startedAt: at('2026-11-20T10:00:00.000Z'),
        endedAt: at('2026-11-20T12:00:00.000Z'),
        totals: { turns: 3 },
      });
      expect([...(session?.models ?? [])].sort()).toEqual(['haiku', 'opus']);
      expect(conversation).toMatchObject({ sessionId: null, totals: { turns: 3 } });
      expect(await repository.subject({ kind: 'session', sessionId: 'session-1' }, BOB)).toBeNull();
    });

    it('answers no model for a subject whose turns used none', async () => {
      fresh();
      await record(aTurn({ turnId: 'bare', sessionId: 'session-bare', models: [] }));

      const summary = await repository.subject(
        { kind: 'session', sessionId: 'session-bare' },
        ALICE,
      );

      expect(summary?.models).toEqual([]);
    });

    it('pages the turns newest first, before a turn', async () => {
      fresh();
      await threeTurns();
      const subject = { kind: 'session', sessionId: 'session-1' } as const;

      const first = await repository.turns(subject, ALICE, null, 1);
      const anchor = first[0] as UsageTurn;
      const rest = await repository.turns(
        subject,
        ALICE,
        { completedAt: anchor.completedAt, turnId: anchor.turnId },
        5,
      );

      expect(first.map((turn) => turn.turnId)).toEqual(['t-3', 't-2']);
      expect(rest.map((turn) => turn.turnId)).toEqual(['t-2', 't-1']);
      expect(rest[0]).toMatchObject({
        userId: ALICE,
        workspacePath: '/b',
        outcome: 'completed',
        costBasis: 'exact',
        engineBaseline: { v: 1, n: 2 },
        models: [
          {
            model: 'haiku',
            canonicalModel: 'claude-haiku',
            tokens: { inputTokens: 2 },
            priceBasis: 'list',
          },
          {
            model: 'opus',
            canonicalModel: 'claude-opus',
            tokens: { inputTokens: 1 },
            priceBasis: 'list',
          },
        ],
      });
      expect(anchor.models).toEqual([]);
      expect(await repository.turns(subject, BOB, null, 5)).toEqual([]);
    });

    it('reads back a model of unknown cost and no canonical name as such', async () => {
      fresh();
      await record(
        unknownCost('unknown-model', {
          sessionId: 'session-unknown',
          models: [{ ...aModel('opus', { inputTokens: 4 }, null), canonicalModel: null }],
        }),
      );

      const [turn] = await repository.turns(
        { kind: 'session', sessionId: 'session-unknown' },
        ALICE,
        null,
        5,
      );

      expect(turn).toMatchObject({ cost: null, costBasis: 'baselineUnknown' });
      expect(turn?.models).toEqual([
        {
          model: 'opus',
          canonicalModel: null,
          tokens: { inputTokens: 4 },
          cost: null,
          priceBasis: null,
        },
      ]);
    });

    it('answers the newest baseline of the conversation that is not null', async () => {
      fresh();
      await threeTurns();

      expect(await repository.latestBaseline('claude', 'conv-1')).toEqual({ v: 1, n: 2 });
      expect(await repository.latestBaseline('claude', 'conv-none')).toBeNull();
      expect(await repository.latestBaseline('other', 'conv-1')).toBeNull();
    });
  });

  describe('export', () => {
    async function mixed(): Promise<void> {
      await record(
        aTurn({
          turnId: 'x-1',
          completedAt: at('2026-11-05T10:00:00.000Z'),
          cost: usd('0.4'),
          models: [
            aModel('opus', { inputTokens: 10, outputTokens: 10, cacheReadTokens: 3 }, '0.3'),
            aModel('haiku', { inputTokens: 5 }, '0.1'),
          ],
        }),
        costing('x-2', '0.25', {
          completedAt: at('2026-11-05T12:00:00.000Z'),
          workspacePath: '/other',
        }),
        unknownCost('x-3', { completedAt: at('2026-11-06T10:00:00.000Z') }),
        aTurn({ turnId: 'x-4', completedAt: at('2026-11-07T10:00:00.000Z'), models: [] }),
      );
    }

    it('counts one row per turn and model, or per day, folder and model', async () => {
      fresh();
      await mixed();

      expect(await repository.exportCount(aUsageScope(), 'turn', 'UTC')).toBe(5);
      expect(await repository.exportCount(aUsageScope(), 'day', 'UTC')).toBe(5);
      expect(await repository.exportCount(aUsageScope({ models: ['opus'] }), 'turn', 'UTC')).toBe(
        3,
      );
    });

    it.each(['turn', 'day'] as const)(
      'sums, at the level of the %s, to the totals of the same scope — S-52',
      async (level) => {
        fresh();
        await mixed();

        const rows = await collect(repository.exportRows(aUsageScope(), level, 'UTC'));
        const totals = await repository.totals(aUsageScope());

        expect(sumOf(rows)).toEqual({ tokens: totals.tokens, cost: totals.cost.toDecimal() });
      },
    );

    it('writes the turn, its model and its cost — none for a turn of unknown cost', async () => {
      fresh();
      await mixed();

      const rows = await collect(repository.exportRows(aUsageScope(), 'turn', 'UTC'));

      expect(rows.map((row) => [row.turnId, row.model])).toEqual([
        ['x-1', 'haiku'],
        ['x-1', 'opus'],
        ['x-2', 'opus'],
        ['x-3', 'opus'],
        ['x-4', ''],
      ]);
      expect(rows[3]).toMatchObject({ cost: null, costBasis: 'baselineUnknown', day: null });
      expect(rows[0]).toMatchObject({
        completedAt: at('2026-11-05T10:00:00.000Z'),
        sessionId: 'session-1',
        engine: 'claude',
        conversationId: 'conv-1',
        folder: '/srv/app',
        outcome: 'completed',
      });
    });

    it('writes the day in the zone of the export', async () => {
      fresh();
      await record(costing('late', '0.1', { completedAt: at('2026-11-11T02:59:00.000Z') }));

      const [row] = await collect(repository.exportRows(aUsageScope(), 'day', 'America/Sao_Paulo'));

      expect(row).toMatchObject({ day: '2026-11-10', completedAt: null, turnId: null, turns: 1 });
    });

    it(`reads past a page of ${String(EXPORT_PAGE_ROWS)} rows, each row once and in order`, async () => {
      fresh();
      await insertBulkTurns(connection.db, {
        prefix: 'bulk',
        count: 2 * EXPORT_PAGE_ROWS + 500,
        userId: ALICE,
        folder: '/bulk',
        start: at('2026-11-02T00:00:00.000Z'),
        recordedAt: at('2026-11-02T00:00:00.000Z'),
        withModel: true,
      });

      const rows = await collect(repository.exportRows(aUsageScope(), 'turn', 'UTC'));
      const instants = rows.map((row) => row.completedAt?.getTime() ?? 0);

      expect(rows).toHaveLength(2 * EXPORT_PAGE_ROWS + 500);
      expect(new Set(rows.map((row) => row.turnId)).size).toBe(rows.length);
      expect(instants).toEqual([...instants].sort((a, b) => a - b));
    });

    it('leaves out a turn recorded after the export began', async () => {
      fresh();
      await record(costing('before', '0.1'));
      clock.advance(60_000);
      await record(costing('after', '0.1'));
      clock.set(NOW);

      expect(await collect(repository.exportRows(aUsageScope(), 'turn', 'UTC'))).toHaveLength(1);
    });
  });

  describe('purgeBefore', () => {
    const cutoff = at('2026-11-10T00:00:00.000Z');

    it('keeps a turn exactly at the cutoff and removes the older, models included — S-60, S-62', async () => {
      fresh();
      await record(
        costing('older', '0.1', { completedAt: new Date(cutoff.getTime() - 1) }),
        costing('exactly', '0.1', { completedAt: cutoff }),
        costing('newer', '0.1', { completedAt: new Date(cutoff.getTime() + 1) }),
      );

      expect(await repository.purgeBefore(cutoff, 100)).toBe(1);
      expect(await repository.purgeBefore(cutoff, 100)).toBe(0);
      expect(await countUsageRows(connection.db, 'usage_turns')).toBe(2);
      expect(await countUsageRows(connection.db, 'usage_turn_models', 'older')).toBe(0);
    });

    it('removes at most a batch at a time', async () => {
      fresh();
      await record(
        ...Array.from({ length: 5 }, (_, index) =>
          costing(`old-${String(index)}`, '0.1', {
            completedAt: at(`2026-11-0${String(index + 1)}T00:00:00.000Z`),
          }),
        ),
      );

      expect(await repository.purgeBefore(cutoff, 2)).toBe(2);
      expect(await repository.purgeBefore(cutoff, 2)).toBe(2);
      expect(await repository.purgeBefore(cutoff, 2)).toBe(1);
      expect(await repository.purgeBefore(cutoff, 2)).toBe(0);
    });

    it('never removes a recent turn written while it purges — S-61', async () => {
      fresh();
      await record(
        ...Array.from({ length: 20 }, (_, index) =>
          costing(`stale-${String(index)}`, '0.1', { completedAt: at('2026-11-01T00:00:00.000Z') }),
        ),
      );
      const recent = Array.from({ length: 20 }, (_, index) =>
        costing(`recent-${String(index)}`, '0.1', { completedAt: at('2026-11-20T00:00:00.000Z') }),
      );

      const [removed] = await Promise.all([
        repository.purgeBefore(cutoff, 1_000),
        ...recent.map((turn) => repository.record(turn)),
      ]);

      expect(removed).toBe(20);
      expect(await countUsageRows(connection.db, 'usage_turns', 'recent-%')).toBe(20);
      expect(await countUsageRows(connection.db, 'usage_turns', 'stale-%')).toBe(0);
    });
  });
});
