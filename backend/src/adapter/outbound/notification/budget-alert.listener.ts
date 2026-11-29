import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { NotifyBudgetAlertUseCase } from '@application/notification';
import { UserId } from '@domain/auth';
import { USAGE_BUDGET_ALERT_RAISED } from '@adapter/outbound/usage/emitter-budget-alerts';
import type { BudgetAlertRaisedEvent } from '@adapter/outbound/usage/emitter-budget-alerts';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The consumer that pushes a budget's alert to its owner's phones (plan 16, B-25). It does not
 * wait: the producer is the write of a turn, and a provider must never be in its path.
 */
@Injectable()
export class PushOnBudgetAlert {
  constructor(
    @Inject(NotifyBudgetAlertUseCase) private readonly notify: NotifyBudgetAlertUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(USAGE_BUDGET_ALERT_RAISED)
  handle(event: BudgetAlertRaisedEvent): void {
    const line = {
      op: 'push.send',
      layer: 'adapter',
      module: 'notification',
      kind: 'budgetAlert',
      alertId: event.alertId,
    };

    void this.notify
      .execute({ ...event, userId: UserId.create(event.userId) })
      .then((sent) => {
        this.logger.debug({ ...line, sent }, 'the alert of a budget was pushed');
      })
      .catch((error: unknown) => {
        this.logger.warn({ ...line, err: error }, 'the alert of a budget could not be pushed');
      });
  }
}
