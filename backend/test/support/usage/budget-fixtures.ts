import { vi } from 'vitest';

import type { BudgetRepository } from '@application/usage';
import type { Budget } from '@domain/usage';

const AT = new Date('2026-11-29T12:00:00.000Z');

/** One dollar, in the units a dollar budget keeps: nano-dollars. */
export const DOLLAR = 1_000_000_000n;

/** A budget with every field a test does not care about filled in — $10 a day, warn only. */
export function aBudget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'b1',
    userId: 'auth|alice',
    scope: 'user',
    folder: null,
    period: 'day',
    unit: 'usd',
    limit: 10n * DOLLAR,
    thresholds: [50, 80, 100],
    mode: 'notify',
    push: false,
    createdAt: AT,
    updatedAt: AT,
    deletedAt: null,
    ...overrides,
  };
}

/** A budget repository whose every method is a stub. */
export function stubBudgets(): {
  [K in keyof BudgetRepository]: ReturnType<typeof vi.fn>;
} & BudgetRepository {
  return {
    live: vi.fn().mockResolvedValue([]),
    find: vi.fn().mockResolvedValue(null),
    liveOfScope: vi.fn().mockResolvedValue(null),
    insert: vi.fn().mockImplementation((budget: Budget) => Promise.resolve(budget)),
    update: vi.fn().mockImplementation((budget: Budget) => Promise.resolve(budget)),
    blockingOwners: vi.fn().mockResolvedValue([]),
    spentOf: vi.fn().mockResolvedValue(0n),
    insertAlerts: vi.fn().mockImplementation((alerts: unknown[]) => Promise.resolve(alerts)),
    alertsOf: vi.fn().mockResolvedValue([]),
    markSeen: vi.fn().mockResolvedValue(null),
  } as never;
}
