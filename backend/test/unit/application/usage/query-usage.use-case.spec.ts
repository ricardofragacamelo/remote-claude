import { describe, expect, it, vi } from 'vitest';

import {
  addTotals,
  bucketStarts,
  decodeCursor,
  encodeCursor,
  granularityFor,
  isObject,
  NO_TOTALS,
  QueryUsageUseCase,
  resolvePeriod,
  SERIES_TOP_MODELS,
  topModels,
} from '@application/usage';
import type { BreakdownRow, ConversationTitles, UsageTotals } from '@application/usage';
import { UsageCursorInvalidError, UsageForbiddenError, UsageNotFoundError } from '@domain/usage';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { aTurn, stubRepository, totals } from '../../../support/usage/usage-fixtures';

const NOW = new Date('2026-11-29T15:00:00.000Z');
const QUERY = { from: null, to: null, timeZone: null, models: [], folder: null };

function useCase(
  zone: string | null = null,
  titles?: ConversationTitles,
): {
  queries: QueryUsageUseCase;
  repository: ReturnType<typeof stubRepository>;
} {
  const repository = stubRepository();
  const settings = {
    read: vi.fn().mockResolvedValue({ timeZone: zone, rate: null }),
    save: vi.fn(),
  };
  const queries = new QueryUsageUseCase(
    repository,
    settings,
    titles ?? { titleOf: vi.fn().mockResolvedValue('Fix the build') },
    new FixedClock(NOW),
  );
  return { queries, repository };
}

/** A row of a breakdown, with only what a test cares about. */
function row(key: string, overrides: Partial<BreakdownRow> = {}): BreakdownRow {
  return {
    key,
    folder: '/srv/app',
    sessionId: null,
    engine: 'claude',
    conversationId: key,
    model: 'opus',
    startedAt: NOW,
    lastActivityAt: NOW,
    totals: totals(1, '1'),
    sortValue: '1',
    ...overrides,
  };
}

/** The `from` of every call to `totals`, as ISO strings. */
function askedFroms(repository: ReturnType<typeof stubRepository>): string[] {
  return repository.totals.mock.calls.map((call) => (call[0] as { from: Date }).from.toISOString());
}

describe('QueryUsageUseCase — plan 16, B-09', () => {
  it('answers the period and the three cards with what came before each, in the user zone — S-32', async () => {
    const { queries, repository } = useCase('America/Sao_Paulo');
    repository.totals.mockResolvedValue(totals(2, '1'));

    const summary = await queries.summary('auth|alice', QUERY);

    expect(summary.timeZone).toBe('America/Sao_Paulo');
    expect(summary.cards.today).toMatchObject({ from: '2026-11-29', to: '2026-11-29' });
    expect(summary.cards.last7Days).toMatchObject({ from: '2026-11-23', to: '2026-11-29' });
    expect(summary.cards.month).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
    expect(askedFroms(repository)).toEqual(
      expect.arrayContaining([
        '2026-11-28T03:00:00.000Z',
        '2026-11-16T03:00:00.000Z',
        '2026-10-01T03:00:00.000Z',
      ]),
    );
  });

  it('falls back to UTC for a user who never recorded a zone, and prefers the zone asked', async () => {
    const { queries, repository } = useCase(null);
    repository.totals.mockResolvedValue(NO_TOTALS);

    await expect(queries.zoneOf('auth|alice', null)).resolves.toBe('UTC');
    await expect(queries.zoneOf('auth|alice', 'Asia/Kolkata')).resolves.toBe('Asia/Kolkata');
  });

  it('fills every bucket of the period, an empty one with zeros — S-34', async () => {
    const { queries, repository } = useCase('UTC');
    repository.series.mockResolvedValue({
      cells: [{ bucket: '2026-11-02', model: 'opus', totals: totals(1, '2') }],
      buckets: [{ bucket: '2026-11-02', totals: totals(1, '2') }],
    });

    const series = await queries.timeseries('auth|alice', {
      ...QUERY,
      from: '2026-11-01',
      to: '2026-11-03',
      granularity: null,
    });

    expect(series.buckets.map((bucket) => [bucket.start, bucket.totals.turns])).toEqual([
      ['2026-11-01', 0],
      ['2026-11-02', 1],
      ['2026-11-03', 0],
    ]);
    expect(series.granularity).toBe('day');
  });

  it('names the top models and sums the rest as others, keeping the bucket whole — S-35', async () => {
    const { queries, repository } = useCase('UTC');
    const models = Array.from({ length: SERIES_TOP_MODELS + 2 }, (_, index) => `m${String(index)}`);
    repository.series.mockResolvedValue({
      cells: models.map((model, index) => ({
        bucket: '2026-11-01',
        model,
        totals: totals(1, String(10 - index)),
      })),
      buckets: [{ bucket: '2026-11-01', totals: totals(7, '49') }],
    });

    const series = await queries.timeseries('auth|alice', {
      ...QUERY,
      from: '2026-11-01',
      to: '2026-11-01',
      granularity: 'day',
    });
    const [bucket] = series.buckets;
    const sum = (bucket?.models ?? []).reduce<UsageTotals>(
      (acc, entry) => addTotals(acc, entry.totals),
      NO_TOTALS,
    );

    expect(series.others).toBe(true);
    expect(series.models).toHaveLength(SERIES_TOP_MODELS);
    expect(sum.cost.toDecimal(0)).toBe('49');
    expect(bucket?.totals.turns).toBe(7);
  });

  it('cuts a long period by week and a longer one by month (B-16)', () => {
    const at = (from: string, to: string) => resolvePeriod({ from, to }, 'UTC', NOW);

    expect(granularityFor(at('2026-11-01', '2026-11-29'))).toBe('day');
    expect(granularityFor(at('2026-01-01', '2026-11-29'))).toBe('week');
    expect(granularityFor(at('2024-01-01', '2026-11-29'))).toBe('month');
    expect(bucketStarts(at('2026-11-25', '2026-12-02'), 'week')).toEqual([
      '2026-11-23',
      '2026-11-30',
    ]);
  });

  it('orders the top models by cost, then tokens, then name', () => {
    expect(
      topModels([
        { model: 'b', totals: totals(1, '0', 5) },
        { model: 'a', totals: totals(1, '0', 5) },
        { model: 'c', totals: totals(1, '0', 9) },
        { model: 'd', totals: totals(1, '3') },
      ]),
    ).toEqual(['d', 'c', 'a', 'b']);
  });

  it('pages a breakdown with a cursor that keeps its snapshot — S-38, S-39', async () => {
    const { queries, repository } = useCase('UTC');
    repository.breakdown.mockResolvedValue([
      row('a', { sortValue: '3' }),
      row('b', { sortValue: '2' }),
      row('c'),
    ]);
    const ask = {
      ...QUERY,
      dimension: 'conversation' as const,
      sort: 'cost' as const,
      order: 'desc' as const,
      search: null,
      cursor: null,
      limit: 2,
    };

    const first = await queries.breakdown('auth|alice', ask);
    const cursor = decodeCursor(first.nextCursor ?? '', isObject);

    expect(first.rows.map((entry) => entry.key)).toEqual(['a', 'b']);
    expect(first.rows[0]?.title).toBe('Fix the build');
    expect(cursor).toEqual({ v: '2', k: 'b', a: NOW.toISOString() });

    repository.breakdown.mockResolvedValue([row('c')]);
    const second = await queries.breakdown('auth|alice', { ...ask, cursor: first.nextCursor });

    expect(second.nextCursor).toBeNull();
    expect(repository.breakdown).toHaveBeenLastCalledWith(
      expect.objectContaining({ recordedUpTo: NOW }),
      expect.objectContaining({ after: { value: '2', key: 'b' } }),
    );
  });

  it('refuses a cursor it never handed out', async () => {
    const { queries } = useCase('UTC');

    await expect(
      queries.breakdown('auth|alice', {
        ...QUERY,
        dimension: 'folder',
        sort: 'name',
        order: 'asc',
        search: null,
        cursor: encodeCursor({ v: 1 }),
        limit: 10,
      }),
    ).rejects.toBeInstanceOf(UsageCursorInvalidError);
  });

  it('names no title for a folder or a model row', async () => {
    const titles = { titleOf: vi.fn() };
    const { queries, repository } = useCase('UTC', titles);
    repository.breakdown.mockResolvedValue([
      row('/srv/app', { engine: null, conversationId: null }),
    ]);

    const page = await queries.breakdown('auth|alice', {
      ...QUERY,
      dimension: 'folder',
      sort: 'name',
      order: 'asc',
      search: null,
      cursor: null,
      limit: 10,
    });

    expect(page.rows[0]?.title).toBeNull();
    expect(titles.titleOf).not.toHaveBeenCalled();
  });

  it('answers the facets of the period', async () => {
    const { queries, repository } = useCase('UTC');
    repository.facets.mockResolvedValue({ models: ['opus'], folders: ['/srv/app'] });

    await expect(
      queries.facets('auth|alice', { from: null, to: null, timeZone: null }),
    ).resolves.toEqual({ models: ['opus'], folders: ['/srv/app'] });
  });

  it('refuses the detail of a session of somebody else, and of one with no turn — S-41', async () => {
    const { queries, repository } = useCase('UTC');
    const subject = { kind: 'session' as const, sessionId: 's1' };

    repository.ownersOf.mockResolvedValueOnce(['auth|bob']);
    await expect(queries.detail('auth|alice', subject, null)).rejects.toBeInstanceOf(
      UsageForbiddenError,
    );

    repository.ownersOf.mockResolvedValueOnce([]);
    await expect(queries.detail('auth|alice', subject, null)).rejects.toBeInstanceOf(
      UsageNotFoundError,
    );

    repository.ownersOf.mockResolvedValueOnce(['auth|alice']);
    repository.subject.mockResolvedValueOnce(null);
    await expect(
      queries.detail(
        'auth|alice',
        { kind: 'conversation', engine: 'claude', conversationId: 'c1' },
        null,
      ),
    ).rejects.toBeInstanceOf(UsageNotFoundError);
  });

  it('answers a detail with its turns, paged newest first — S-78', async () => {
    const { queries, repository } = useCase('UTC');
    repository.ownersOf.mockResolvedValue(['auth|alice']);
    repository.subject.mockResolvedValue({
      sessionId: 's1',
      engine: 'claude',
      conversationId: 'conv-1',
      folders: ['/srv/app'],
      models: ['opus'],
      startedAt: NOW,
      endedAt: NOW,
      totals: totals(2, '1'),
    });
    repository.turns.mockResolvedValue(
      Array.from({ length: 51 }, (_, index) => aTurn({ turnId: `t${String(index)}` })),
    );

    const detail = await queries.detail('auth|alice', { kind: 'session', sessionId: 's1' }, null);

    expect(detail.turns).toHaveLength(50);
    expect(detail.title).toBe('Fix the build');
    expect(decodeCursor(detail.nextCursor ?? '', isObject)).toEqual({
      c: '2026-11-29T12:00:00.000Z',
      t: 't49',
    });

    repository.turns.mockResolvedValue([aTurn()]);
    const next = await queries.detail(
      'auth|alice',
      { kind: 'session', sessionId: 's1' },
      detail.nextCursor,
    );
    expect(next.nextCursor).toBeNull();
  });
});
