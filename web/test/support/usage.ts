import { vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type {
  UsageBudget,
  UsageBudgetAlert,
  UsageBudgetStatusPayload,
  UsageBudgetStatusPayloadBudgetsItem,
  UsageBreakdownPagePayload,
  UsageBreakdownPagePayloadRowsItem,
  UsageDetailPayload,
  UsageSummaryPayload,
  UsageTimeseriesPayload,
  UsageTotals,
  UsageTurn,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { listedEngines } from './engines';

/** The zone the specs' user cuts days in. */
export const ZONE = 'America/Sao_Paulo';

/** Totals, every field filled in — each spec overrides only what its scenario is about. */
export function totalsOf(overrides: Partial<UsageTotals> = {}): UsageTotals {
  return {
    turns: 4,
    tokens: {
      inputTokens: 1_000,
      outputTokens: 500,
      cacheReadTokens: 8_000,
      cacheWriteTokens: 200,
    },
    costUsd: '1.250000',
    unknownCostTurns: 0,
    ...overrides,
  };
}

/** No use at all. */
export const ZERO: UsageTotals = { turns: 0, tokens: {}, costUsd: null, unknownCostTurns: 0 };

/** `GET /usage/summary`: some use today, this week and this month, more than the periods before. */
export function aSummary(overrides: Partial<UsageSummaryPayload> = {}): UsageSummaryPayload {
  const card = {
    from: '2026-09-01',
    to: '2026-09-26',
    totals: totalsOf(),
    previous: totalsOf({ costUsd: '1.000000', turns: 2 }),
  };

  return {
    timeZone: ZONE,
    from: '2026-08-28',
    to: '2026-09-26',
    totals: totalsOf({ turns: 12, costUsd: '42.100000' }),
    cards: { today: card, last7Days: card, month: card },
    ...overrides,
  };
}

/** A summary in which nothing was ever counted — the first visit. */
export function anEmptySummary(): UsageSummaryPayload {
  const card = { from: '2026-09-01', to: '2026-09-26', totals: ZERO, previous: ZERO };
  return aSummary({ totals: ZERO, cards: { today: card, last7Days: card, month: card } });
}

/** `GET /usage/timeseries`: three days, two models and "others" — the middle day the biggest. */
export function aSeries(overrides: Partial<UsageTimeseriesPayload> = {}): UsageTimeseriesPayload {
  const cell = (model: string | null, costUsd: string, inputTokens: number) => ({
    model,
    totals: totalsOf({ turns: 1, costUsd, tokens: { inputTokens } }),
  });

  return {
    timeZone: ZONE,
    granularity: 'day',
    models: ['model-a', 'model-b'],
    others: true,
    buckets: [
      {
        start: '2026-09-23',
        totals: totalsOf({ turns: 2, costUsd: '2.000000', tokens: { inputTokens: 300 } }),
        models: [cell('model-a', '1.500000', 200), cell('model-b', '0.500000', 100)],
      },
      {
        start: '2026-09-24',
        totals: totalsOf({ turns: 3, costUsd: '6.800000', tokens: { inputTokens: 900 } }),
        models: [
          cell('model-a', '5.000000', 600),
          cell('model-b', '1.000000', 200),
          cell(null, '0.800000', 100),
        ],
      },
      { start: '2026-09-25', totals: ZERO, models: [] },
    ],
    ...overrides,
  };
}

/** One row of a breakdown. */
export function aRow(
  overrides: Partial<UsageBreakdownPagePayloadRowsItem> = {},
): UsageBreakdownPagePayloadRowsItem {
  return {
    key: 'row-1',
    folder: '/home/u/projects/alpha',
    sessionId: 'sess_1',
    engine: 'claude',
    conversationId: 'conv_0123456789',
    model: 'model-a',
    title: 'Fix the login',
    startedAt: '2026-09-24T12:00:00.000Z',
    totals: totalsOf(),
    cacheHitPercent: 82,
    averageCostUsd: '0.312500',
    lastActivityAt: new Date(Date.now() - 60_000).toISOString(),
    ...overrides,
  };
}

/** A page of a breakdown. */
export function aPage(
  rows: readonly UsageBreakdownPagePayloadRowsItem[] = [aRow()],
  overrides: Partial<UsageBreakdownPagePayload> = {},
): UsageBreakdownPagePayload {
  return { dimension: 'folder', rows, nextCursor: null, ...overrides };
}

/** One turn of a detail. */
export function aTurn(overrides: Partial<UsageTurn> = {}): UsageTurn {
  return {
    turnId: 'turn_1',
    sessionId: 'sess_1',
    completedAt: '2026-09-24T12:05:00.000Z',
    durationMs: 12_300,
    outcome: 'completed',
    costBasis: 'exact',
    costUsd: '0.420000',
    models: [
      {
        model: 'model-a',
        tokens: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 900, cacheWriteTokens: 10 },
        costUsd: '0.420000',
        priceBasis: 'list',
      },
    ],
    ...overrides,
  };
}

/** `GET /usage/sessions/:id`. */
export function aDetail(overrides: Partial<UsageDetailPayload> = {}): UsageDetailPayload {
  return {
    kind: 'session',
    sessionId: 'sess_1',
    engine: 'claude',
    conversationId: 'conv_0123456789',
    title: 'Fix the login',
    folders: ['/home/u/projects/alpha'],
    models: ['model-a'],
    startedAt: '2026-09-24T12:00:00.000Z',
    endedAt: '2026-09-24T12:30:00.000Z',
    totals: totalsOf({ turns: 2 }),
    cacheHitPercent: 82,
    averageCostUsd: '0.625000',
    turns: [aTurn({ turnId: 'turn_2', costBasis: 'baselineUnknown', costUsd: null }), aTurn()],
    nextCursor: null,
    ...overrides,
  };
}

/** A failure shaped as `api.ts` hands one on. */
export function aUsageError(
  code: string,
  messageKey: string,
  params: Readonly<Record<string, unknown>> = {},
): AppError {
  return new AppError(code, messageKey, 'trace-usage', params);
}

/** What the usage backend answers, per path — each in its own shape. */
export interface UsageBackend {
  summary?(path: string): Promise<unknown>;
  series?(path: string): Promise<unknown>;
  breakdown?(path: string): Promise<unknown>;
  facets?(path: string): Promise<unknown>;
  detail?(path: string): Promise<unknown>;
  settings?(): Promise<unknown>;
  rateLimits?(): Promise<unknown>;
  engines?(): Promise<unknown>;
  budgets?(): Promise<unknown>;
  budgetStatus?(): Promise<unknown>;
  alerts?(path: string): Promise<unknown>;
}

/** The answer of the usage backend to `path`, or `undefined` for a path that is not its own. */
function usageAnswer(backend: UsageBackend, path: string): Promise<unknown> | undefined {
  type Answer = ((path: string) => Promise<unknown>) | undefined;
  const routes: readonly (readonly [string, Answer, unknown])[] = [
    ['/usage/summary', backend.summary, aSummary()],
    ['/usage/timeseries', backend.series, aSeries()],
    ['/usage/breakdown', backend.breakdown, aPage()],
    [
      '/usage/facets',
      backend.facets,
      { models: ['model-a', 'model-b'], folders: ['/home/u/projects/alpha'] },
    ],
    ['/usage/sessions/', backend.detail, aDetail()],
    ['/usage/conversations/', backend.detail, aDetail({ kind: 'conversation', sessionId: null })],
    ['/usage/settings', backend.settings, { timeZone: ZONE, rate: null }],
    ['/engines/claude/usage/rate-limits', backend.rateLimits, { applicable: true, windows: [] }],
    // The standings before the list: a prefix of `/usage/budgets` too.
    ['/usage/budgets/status', backend.budgetStatus, { todayCostUsd: '0.000000', budgets: [] }],
    ['/usage/budgets', backend.budgets, { budgets: [] }],
    ['/usage/alerts', backend.alerts, { alerts: [] }],
  ];
  const route = routes.find(([prefix]) => path.startsWith(prefix));

  if (route === undefined) {
    return undefined;
  }

  const [, answer, fallback] = route;
  return answer === undefined ? Promise.resolve(fallback) : answer(path);
}

/**
 * `api.get`, answering the usage screen by path — and the engines and the open folders the frame
 * reads on its own, in their real shapes. Anything else never answers.
 */
export function usageBackend(backend: UsageBackend = {}): MockInstance<typeof api.get> {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path === '/workspaces/open-folders') return Promise.resolve({ folders: [] });
    if (path === '/engines' && backend.engines !== undefined) return backend.engines();
    const engines = listedEngines(path);
    if (engines !== undefined) return Promise.resolve(engines);
    return usageAnswer(backend, path) ?? new Promise(() => undefined);
  });
}

/** The query of the calls to `api.get` whose path starts with `prefix`, as parameters. */
export function callsTo(get: MockInstance<typeof api.get>, prefix: string): URLSearchParams[] {
  return get.mock.calls
    .map(([path]) => path)
    .filter((path) => path.startsWith(prefix))
    .map((path) => new URLSearchParams(path.split('?')[1] ?? ''));
}

/** A budget of the user: daily, ten dollars, the default thresholds, warning only. */
export function aBudget(overrides: Partial<UsageBudget> = {}): UsageBudget {
  return {
    id: 'bud_1',
    scope: 'user',
    folder: null,
    period: 'day',
    unit: 'usd',
    limit: '10.00',
    thresholds: [50, 80, 100],
    mode: 'notify',
    push: false,
    createdAt: '2026-09-20T10:00:00.000Z',
    updatedAt: '2026-09-20T10:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

/** Where a budget stands: 80 % of it spent, near its limit, turning at the next midnight. */
export function aStanding(
  overrides: Partial<UsageBudgetStatusPayloadBudgetsItem> = {},
): UsageBudgetStatusPayloadBudgetsItem {
  return {
    budgetId: 'bud_1',
    periodStart: '2026-09-26T03:00:00.000Z',
    resetsAt: '2026-09-27T03:00:00.000Z',
    spent: '8.00',
    percent: 80,
    state: 'near',
    ...overrides,
  };
}

/** `GET /usage/budgets/status`. */
export function aBudgetStatus(
  budgets: readonly UsageBudgetStatusPayloadBudgetsItem[] = [aStanding()],
  todayCostUsd = '8.000000',
): UsageBudgetStatusPayload {
  return { todayCostUsd, budgets };
}

/** One alert: the 80 % of the daily budget crossed, not seen yet. */
export function anAlert(overrides: Partial<UsageBudgetAlert> = {}): UsageBudgetAlert {
  return {
    id: 'alert_1',
    budget: aBudget(),
    threshold: 80,
    spent: '8.00',
    limit: '10.00',
    periodStart: '2026-09-26T03:00:00.000Z',
    createdAt: '2026-09-26T15:00:00.000Z',
    seenAt: null,
    ...overrides,
  };
}

/** The usage backend with these budgets and their standings. */
export function budgetsBackend(
  budgets: readonly UsageBudget[],
  status: UsageBudgetStatusPayload = aBudgetStatus(),
  backend: UsageBackend = {},
): MockInstance<typeof api.get> {
  return usageBackend({
    budgets: () => Promise.resolve({ budgets }),
    budgetStatus: () => Promise.resolve(status),
    ...backend,
  });
}
