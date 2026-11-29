import { describe, expect, it, vi } from 'vitest';

import { PushOnBudgetAlert } from '@adapter/outbound/notification/budget-alert.listener';
import type { NotifyBudgetAlertUseCase } from '@application/notification';
import { UserId } from '@domain/auth';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const EVENT = { userId: 'auth|alice', alertId: 'alert-1', threshold: 80, period: 'day' } as const;

/** The listener does not wait, so a test lets the microtask queue drain. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function aListener(execute: NotifyBudgetAlertUseCase['execute']) {
  const log = new RecordingLogger();
  const notify = { execute: vi.fn(execute) };
  return {
    log,
    notify,
    listener: new PushOnBudgetAlert(notify as unknown as NotifyBudgetAlertUseCase, log.logger),
  };
}

/** The consumer pushing the alert of a budget to its owner's phones (plan 16, B-25). */
describe('PushOnBudgetAlert — plan 16, B-25', () => {
  it('pushes the alert to its owner, without waiting, and logs how many phones it reached — S-108', async () => {
    const { listener, notify, log } = aListener(() => Promise.resolve(2));

    expect(listener.handle(EVENT)).toBeUndefined();
    await settle();

    expect(notify.execute).toHaveBeenCalledWith({ ...EVENT, userId: UserId.create('auth|alice') });
    expect(log.withOp('push.send')).toEqual([
      expect.objectContaining({ level: 'debug', kind: 'budgetAlert', alertId: 'alert-1', sent: 2 }),
    ]);
  });

  it('warns of a push that failed, and throws nothing at the bus', async () => {
    const { listener, log } = aListener(() => Promise.reject(new Error('the provider is down')));

    listener.handle(EVENT);
    await settle();

    expect(log.withOp('push.send')).toEqual([
      expect.objectContaining({ level: 'warn', kind: 'budgetAlert', alertId: 'alert-1' }),
    ]);
  });
});
