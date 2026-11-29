import { vi } from 'vitest';

import type { UsageRepository, UsageTotals } from '@application/usage';
import { UsdAmount } from '@domain/usage';
import type { UsageTurn } from '@domain/usage';

/** An amount, failing loudly when the decimal is not one. */
export function usd(decimal: string): UsdAmount {
  const amount = UsdAmount.parse(decimal);
  if (amount === null) {
    throw new Error(`${decimal} is not an amount`);
  }
  return amount;
}

/** A turn of usage, with every field a test does not care about filled in. */
export function aTurn(overrides: Partial<UsageTurn> = {}): UsageTurn {
  return {
    turnId: 'turn-1',
    userId: 'auth|alice',
    sessionId: 'session-1',
    engine: 'claude',
    conversationId: 'conv-1',
    workspacePath: '/srv/app',
    completedAt: new Date('2026-11-29T12:00:00.000Z'),
    durationMs: 1_000,
    durationApiMs: 900,
    numTurns: 1,
    outcome: 'completed',
    cost: usd('0.5'),
    costBasis: 'exact',
    engineBaseline: { v: 1, models: {} },
    models: [
      {
        model: 'opus',
        canonicalModel: 'claude-opus-5',
        tokens: { inputTokens: 10, outputTokens: 20 },
        cost: usd('0.5'),
        priceBasis: 'list',
      },
    ],
    ...overrides,
  };
}

/** Totals of [turns] turns, all of known cost, with [cost] dollars and [output] output tokens. */
export function totals(turns: number, cost: string, output = 0): UsageTotals {
  return {
    turns,
    knownCostTurns: turns,
    tokens: output === 0 ? {} : { outputTokens: output },
    cost: usd(cost),
  };
}

/** A repository whose every method is a stub, to be told what to answer. */
export function stubRepository(): {
  [K in keyof UsageRepository]: ReturnType<typeof vi.fn>;
} & UsageRepository {
  return {
    record: vi.fn(),
    latestBaseline: vi.fn(),
    totals: vi.fn(),
    series: vi.fn(),
    breakdown: vi.fn(),
    facets: vi.fn(),
    ownersOf: vi.fn(),
    subject: vi.fn(),
    turns: vi.fn(),
    exportCount: vi.fn(),
    exportRows: vi.fn(),
    purgeBefore: vi.fn(),
  } as never;
}
