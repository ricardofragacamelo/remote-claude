import { describe, expect, it, vi } from 'vitest';

import { UsageController } from '@adapter/inbound/http/usage/usage.controller';
import type {
  ExportUsageUseCase,
  QueryUsageUseCase,
  UsageSettingsUseCases,
} from '@application/usage';
import { UserId } from '@domain/auth';
import { UsdAmount } from '@domain/usage';

const USER = UserId.create('auth|alice');
const NOW = new Date('2026-11-29T12:00:00.000Z');
const TOTALS = { turns: 0, knownCostTurns: 0, tokens: {}, cost: UsdAmount.ZERO };
const CARD = { from: '2026-11-29', to: '2026-11-29', totals: TOTALS, previous: TOTALS };
const DETAIL = {
  kind: 'session',
  sessionId: 's1',
  engine: 'claude',
  conversationId: 'c1',
  title: null,
  folders: [],
  models: [],
  startedAt: NOW,
  endedAt: NOW,
  totals: TOTALS,
  turns: [],
  nextCursor: null,
};

function controller() {
  const queries = {
    summary: vi.fn().mockResolvedValue({
      timeZone: 'UTC',
      from: 'a',
      to: 'b',
      totals: TOTALS,
      cards: { today: CARD, last7Days: CARD, month: CARD },
    }),
    timeseries: vi.fn().mockResolvedValue({
      timeZone: 'UTC',
      granularity: 'day',
      models: [],
      others: false,
      buckets: [],
    }),
    breakdown: vi.fn().mockResolvedValue({ dimension: 'folder', rows: [], nextCursor: null }),
    facets: vi.fn().mockResolvedValue({ models: [], folders: [] }),
    detail: vi.fn().mockResolvedValue(DETAIL),
  };
  const settings = {
    read: vi.fn().mockResolvedValue({ timeZone: null, rate: null }),
    update: vi.fn(),
  };
  const usage = new UsageController(
    queries as unknown as QueryUsageUseCase,
    {} as ExportUsageUseCase,
    settings as unknown as UsageSettingsUseCases,
  );
  return { usage, queries, settings };
}

describe('UsageController — plan 16, B-10', () => {
  it('passes absent filters as nulls and empty lists', async () => {
    const { usage, queries } = controller();

    await usage.summary({}, USER);
    await usage.timeseries({}, USER);
    await usage.breakdown({ dimension: 'folder', sort: 'cost', order: 'desc', limit: 50 }, USER);
    await usage.facets({}, USER);
    await usage.session('s1', {}, USER);

    const none = { from: null, to: null, timeZone: null, models: [], folder: null };
    expect(queries.summary).toHaveBeenCalledWith('auth|alice', none);
    expect(queries.timeseries).toHaveBeenCalledWith('auth|alice', { ...none, granularity: null });
    expect(queries.breakdown).toHaveBeenCalledWith(
      'auth|alice',
      expect.objectContaining({ ...none, search: null, cursor: null }),
    );
    expect(queries.facets).toHaveBeenCalledWith('auth|alice', {
      from: null,
      to: null,
      timeZone: null,
    });
    expect(queries.detail).toHaveBeenCalledWith(
      'auth|alice',
      { kind: 'session', sessionId: 's1' },
      null,
    );
  });

  it('passes every filter that was given', async () => {
    const { usage, queries } = controller();
    const given = {
      from: '2026-11-01',
      to: '2026-11-29',
      tz: 'UTC',
      model: ['opus'],
      folder: '/srv/app',
    };

    await usage.timeseries({ ...given, granularity: 'week' }, USER);
    await usage.breakdown(
      { ...given, dimension: 'model', q: 'op', sort: 'name', order: 'asc', cursor: 'c', limit: 10 },
      USER,
    );
    await usage.facets({ from: '2026-11-01', to: '2026-11-29', tz: 'UTC' }, USER);
    await usage.conversation('claude', 'c1', { cursor: 'next' }, USER);

    const filters = {
      from: '2026-11-01',
      to: '2026-11-29',
      timeZone: 'UTC',
      models: ['opus'],
      folder: '/srv/app',
    };
    expect(queries.timeseries).toHaveBeenCalledWith('auth|alice', {
      ...filters,
      granularity: 'week',
    });
    expect(queries.breakdown).toHaveBeenCalledWith(
      'auth|alice',
      expect.objectContaining({ ...filters, search: 'op', cursor: 'c', limit: 10 }),
    );
    expect(queries.facets).toHaveBeenCalledWith('auth|alice', {
      from: '2026-11-01',
      to: '2026-11-29',
      timeZone: 'UTC',
    });
    expect(queries.detail).toHaveBeenCalledWith(
      'auth|alice',
      { kind: 'conversation', engine: 'claude', conversationId: 'c1' },
      'next',
    );
  });

  it('reads the settings of the caller', async () => {
    const { usage } = controller();
    await expect(usage.readSettings(USER)).resolves.toEqual({ timeZone: null, rate: null });
  });
});
