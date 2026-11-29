import type { UserId } from '@domain/auth';
import { PushMessage } from '@domain/notification';
import type { PushAudience } from './ports/push-audience.port';
import type { PushSender } from './ports/push.port';
import type { PushOutcomes } from './ports/push-outcome.port';

/** What a budget's alert says to a phone: whose, which alert, which threshold, which period. */
export interface BudgetAlertPush {
  readonly userId: UserId;
  readonly alertId: string;
  readonly threshold: number;
  readonly period: 'day' | 'month';
}

/**
 * Pushes the alert of a usage budget to every approved phone of its owner (plan 16, B-25, D-14), in
 * each phone's language, with the threshold and the period and nothing else (S-108) — one attempt
 * each: the alert is already in the web's notification centre, and a push is a courtesy. Every
 * outcome goes back to its device, as every push's does (plan 17, D-05).
 *
 * @returns how many phones it was sent to
 */
export class NotifyBudgetAlertUseCase {
  constructor(
    private readonly audience: PushAudience,
    private readonly sender: PushSender,
    private readonly outcomes: PushOutcomes,
  ) {}

  async execute(push: BudgetAlertPush): Promise<number> {
    let sent = 0;

    for (const device of await this.audience.approvedDevices(push.userId)) {
      if (device.pushToken === null) {
        continue;
      }
      const outcome = await this.sender.send(
        PushMessage.budgetAlert(
          { deviceId: device.id, token: device.pushToken, locale: device.locale },
          { alertId: push.alertId, threshold: push.threshold, period: push.period },
        ),
      );
      await this.outcomes.record({
        userId: push.userId,
        deviceId: device.id,
        delivery: outcome.delivery,
      });
      sent += 1;
    }

    return sent;
  }
}
