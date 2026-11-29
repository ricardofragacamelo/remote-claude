import { EventEmitter2 } from '@nestjs/event-emitter';

import type { BudgetAlert, BudgetAlertNotifier } from '@application/usage';
import type { Budget } from '@domain/usage';
import type { Logger } from '@shared/logging/logger';

export const USAGE_BUDGET_ALERT_RAISED = 'usage.budgetAlertRaised';

/** What the bus carries of an alert to push: whose, which, the threshold and the period. */
export interface BudgetAlertRaisedEvent {
  readonly userId: string;
  readonly alertId: string;
  readonly threshold: number;
  readonly period: 'day' | 'month';
}

/**
 * The alert of a budget with push on, on the internal bus (plan 16, B-25) — `notification` is
 * reached by the bus and never by import (docs/architecture/backend/03-modules.md#comunicação-assíncrona).
 * It never rejects: what a consumer throws is logged and goes no further.
 */
export class EmitterBudgetAlerts implements BudgetAlertNotifier {
  constructor(
    private readonly emitter: EventEmitter2,
    private readonly logger: Logger,
  ) {}

  notify(alert: BudgetAlert, budget: Budget): Promise<void> {
    const event: BudgetAlertRaisedEvent = {
      userId: budget.userId,
      alertId: alert.id,
      threshold: alert.threshold,
      period: budget.period,
    };
    const line = {
      op: 'usage.budgetAlert',
      layer: 'adapter',
      alertId: alert.id,
      threshold: alert.threshold,
    };

    try {
      this.logger.debug(line, `publishing ${USAGE_BUDGET_ALERT_RAISED} on the internal bus`);
      this.emitter.emit(USAGE_BUDGET_ALERT_RAISED, event);
    } catch (error) {
      this.logger.error(
        { ...line, err: error },
        `a consumer of ${USAGE_BUDGET_ALERT_RAISED} failed`,
      );
    }

    return Promise.resolve();
  }
}
