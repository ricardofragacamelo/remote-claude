import { describe, expect, it } from 'vitest';

import {
  averageCost,
  breakdownPayload,
  cacheHitPercent,
  detailPayload,
  settingsPayload,
  summaryPayload,
  timeseriesPayload,
  totalsPayload,
} from '@adapter/inbound/http/usage/usage.presenter';
import type {
  BreakdownRowView,
  CardView,
  DetailView,
  TimeseriesView,
  UsageTotals,
} from '@application/usage';
import { UsdAmount } from '@domain/usage';
import { aTurn, totals, usd } from '../../../../../support/usage/usage-fixtures';

/** Totals where only [known] of [turns] turns reported a cost. */
function partial(turns: number, known: number, cost: string): UsageTotals {
  return { turns, knownCostTurns: known, tokens: {}, cost: usd(cost) };
}

const NONE: UsageTotals = { turns: 0, knownCostTurns: 0, tokens: {}, cost: UsdAmount.ZERO };

const TOTALS_WIRE = { turns: 2, tokens: {}, costUsd: '1.000000', unknownCostTurns: 0 };

const STARTED = new Date('2026-11-29T10:00:00.000Z');
const ENDED = new Date('2026-11-29T11:00:00.000Z');

function aCard(): CardView {
  return { from: '2026-11-29', to: '2026-11-30', totals: totals(2, '1'), previous: NONE };
}

function aBreakdownRow(overrides: Partial<BreakdownRowView> = {}): BreakdownRowView {
  return {
    key: 'conv-1',
    folder: '/srv/app',
    sessionId: 'session-1',
    engine: 'claude',
    conversationId: 'conv-1',
    model: null,
    startedAt: STARTED,
    lastActivityAt: ENDED,
    totals: totals(2, '1'),
    sortValue: 1,
    title: 'Fix the build',
    ...overrides,
  };
}

describe('totalsPayload', () => {
  it('carries the cost as a six-place decimal when every turn reported one', () => {
    expect(totalsPayload(totals(2, '1', 30))).toEqual({
      turns: 2,
      tokens: { outputTokens: 30 },
      costUsd: '1.000000',
      unknownCostTurns: 0,
    });
  });

  it('is null in cost only when there were turns and none of known cost — S-46', () => {
    expect(totalsPayload(partial(3, 0, '0'))).toMatchObject({ costUsd: null, unknownCostTurns: 3 });
  });

  it('carries a zero cost, not null, when there were no turns at all', () => {
    expect(totalsPayload(NONE)).toMatchObject({ costUsd: '0.000000', unknownCostTurns: 0 });
  });

  it('counts the turns of unknown cost apart, and sums the known ones — S-46', () => {
    expect(totalsPayload(partial(5, 2, '0.4'))).toMatchObject({
      costUsd: '0.400000',
      unknownCostTurns: 3,
    });
  });
});

describe('cacheHitPercent — S-45', () => {
  it('is null with no input at all', () => {
    expect(cacheHitPercent(NONE)).toBeNull();
  });

  it('is cache read over all input, as a whole percent', () => {
    const withCache: UsageTotals = {
      ...NONE,
      tokens: { inputTokens: 1, cacheReadTokens: 2, cacheWriteTokens: 0 },
    };

    expect(cacheHitPercent(withCache)).toBe(67);
  });
});

describe('averageCost — S-46', () => {
  it('is null with no turn of known cost', () => {
    expect(averageCost(partial(4, 0, '0'))).toBeNull();
  });

  it('divides by the turns of known cost alone', () => {
    expect(averageCost(partial(10, 4, '2'))).toBe('0.500000');
  });

  it('divides nano-dollars as integers, dropping the remainder', () => {
    expect(averageCost(partial(3, 3, '0.000000001'))).toBe('0.000000');
    expect(averageCost(partial(3, 3, '1'))).toBe('0.333333');
  });
});

describe('the payload of each read of the screen', () => {
  it('shapes a summary with its three cards', () => {
    const card = aCard();

    expect(
      summaryPayload({
        timeZone: 'UTC',
        from: '2026-11-01',
        to: '2026-11-30',
        totals: totals(2, '1'),
        cards: { today: card, last7Days: card, month: card },
      }),
    ).toEqual({
      timeZone: 'UTC',
      from: '2026-11-01',
      to: '2026-11-30',
      totals: TOTALS_WIRE,
      cards: {
        today: {
          from: '2026-11-29',
          to: '2026-11-30',
          totals: TOTALS_WIRE,
          previous: { turns: 0, tokens: {}, costUsd: '0.000000', unknownCostTurns: 0 },
        },
        last7Days: expect.objectContaining({ totals: TOTALS_WIRE }) as unknown,
        month: expect.objectContaining({ totals: TOTALS_WIRE }) as unknown,
      },
    });
  });

  it('shapes a series with its models and the "others" bucket', () => {
    const view: TimeseriesView = {
      timeZone: 'UTC',
      granularity: 'day',
      models: ['opus'],
      others: true,
      buckets: [
        {
          start: '2026-11-29',
          totals: totals(2, '1'),
          models: [
            { model: 'opus', totals: totals(2, '1') },
            { model: null, totals: NONE },
          ],
        },
      ],
    };

    const payload = timeseriesPayload(view);

    expect(payload).toMatchObject({ timeZone: 'UTC', granularity: 'day', others: true });
    expect(payload.models).toEqual(['opus']);
    expect(payload.models).not.toBe(view.models);
    expect(payload.buckets[0]?.totals).toEqual(TOTALS_WIRE);
    expect(payload.buckets[0]?.models.map((entry) => entry.model)).toEqual(['opus', null]);
  });

  it('shapes a breakdown row with its title, cache hit and average cost', () => {
    const payload = breakdownPayload({
      dimension: 'conversation',
      rows: [aBreakdownRow()],
      nextCursor: 'next',
    });

    expect(payload).toEqual({
      dimension: 'conversation',
      rows: [
        {
          key: 'conv-1',
          folder: '/srv/app',
          sessionId: 'session-1',
          engine: 'claude',
          conversationId: 'conv-1',
          model: null,
          title: 'Fix the build',
          startedAt: STARTED.toISOString(),
          totals: TOTALS_WIRE,
          cacheHitPercent: null,
          averageCostUsd: '0.500000',
          lastActivityAt: ENDED.toISOString(),
        },
      ],
      nextCursor: 'next',
    });
  });

  it('writes a breakdown row with no start as null', () => {
    const payload = breakdownPayload({
      dimension: 'model',
      rows: [aBreakdownRow({ startedAt: null })],
      nextCursor: null,
    });

    expect(payload.rows[0]?.startedAt).toBeNull();
    expect(payload.nextCursor).toBeNull();
  });

  it('shapes a detail with its turns, a turn of unknown cost carried as null', () => {
    const known = aTurn();
    const unknown = aTurn({
      turnId: 'turn-2',
      cost: null,
      costBasis: 'baselineUnknown',
      models: [
        {
          model: 'sonnet',
          canonicalModel: null,
          tokens: {},
          cost: null,
          priceBasis: null,
        },
      ],
    });
    const view: DetailView = {
      kind: 'conversation',
      sessionId: null,
      engine: 'claude',
      conversationId: 'conv-1',
      title: null,
      folders: ['/srv/app'],
      models: ['opus', 'sonnet'],
      startedAt: STARTED,
      endedAt: ENDED,
      totals: partial(2, 1, '0.5'),
      turns: [known, unknown],
      nextCursor: null,
    };

    const payload = detailPayload(view);

    expect(payload).toMatchObject({
      kind: 'conversation',
      sessionId: null,
      title: null,
      folders: ['/srv/app'],
      models: ['opus', 'sonnet'],
      startedAt: STARTED.toISOString(),
      endedAt: ENDED.toISOString(),
      totals: { costUsd: '0.500000', unknownCostTurns: 1 },
      cacheHitPercent: null,
      averageCostUsd: '0.500000',
      nextCursor: null,
    });
    expect(payload.turns[0]).toEqual({
      turnId: 'turn-1',
      sessionId: 'session-1',
      completedAt: known.completedAt.toISOString(),
      durationMs: 1_000,
      outcome: 'completed',
      costBasis: 'exact',
      costUsd: '0.500000',
      models: [
        {
          model: 'opus',
          tokens: { inputTokens: 10, outputTokens: 20 },
          costUsd: '0.500000',
          priceBasis: 'list',
        },
      ],
    });
    expect(payload.turns[1]).toMatchObject({
      costUsd: null,
      models: [{ model: 'sonnet', costUsd: null, priceBasis: null }],
    });
  });

  it('shapes the settings', () => {
    const rate = { currency: 'BRL', value: '5.4', informedOn: '2026-11-29' };

    expect(settingsPayload({ timeZone: 'America/Sao_Paulo', rate })).toEqual({
      timeZone: 'America/Sao_Paulo',
      rate,
    });
    expect(settingsPayload({ timeZone: null, rate: null })).toEqual({ timeZone: null, rate: null });
  });
});
