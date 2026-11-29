import { describe, expect, it } from 'vitest';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  EmitterBudgetAlerts,
  USAGE_BUDGET_ALERT_RAISED,
} from '@adapter/outbound/usage/emitter-budget-alerts';
import type { BudgetAlert } from '@application/usage';
import { aBudget, DOLLAR } from '../../../../support/usage/budget-fixtures';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const alert: BudgetAlert = {
  id: 'alert-1',
  budgetId: 'b1',
  userId: 'auth|alice',
  periodStart: new Date('2026-11-01T00:00:00.000Z'),
  threshold: 80,
  spent: 8n * DOLLAR,
  limit: 10n * DOLLAR,
  createdAt: new Date('2026-11-29T12:00:00.000Z'),
  seenAt: null,
};

const budget = aBudget({ period: 'month', folder: null, push: true });

/** The alert of a budget with push on, put on the internal bus for `notification` (B-25). */
describe('EmitterBudgetAlerts — plan 16, B-25', () => {
  it('publishes whose alert, which, the threshold and the period — no amount, no folder — S-108', async () => {
    const emitter = new EventEmitter2();
    const log = new RecordingLogger();
    const heard: unknown[] = [];
    emitter.on(USAGE_BUDGET_ALERT_RAISED, (event: unknown) => heard.push(event));

    await new EmitterBudgetAlerts(emitter, log.logger).notify(alert, budget);

    expect(heard).toEqual([
      { userId: 'auth|alice', alertId: 'alert-1', threshold: 80, period: 'month' },
    ]);
    expect(log.withOp('usage.budgetAlert')).toEqual([
      expect.objectContaining({ level: 'debug', alertId: 'alert-1', threshold: 80 }),
    ]);
  });

  it('logs a consumer that throws, and never rejects — the turn is already written', async () => {
    const emitter = new EventEmitter2();
    const log = new RecordingLogger();
    emitter.on(USAGE_BUDGET_ALERT_RAISED, () => {
      throw new Error('the consumer broke');
    });

    await expect(
      new EmitterBudgetAlerts(emitter, log.logger).notify(alert, budget),
    ).resolves.toBeUndefined();

    expect(log.withOp('usage.budgetAlert').map((line) => line.level)).toEqual(['debug', 'error']);
  });
});
