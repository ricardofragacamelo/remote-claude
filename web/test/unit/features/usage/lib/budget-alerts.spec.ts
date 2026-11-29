import { describe, expect, it, vi } from 'vitest';

import { alertNotification, newAlerts } from '@/features/usage/lib/budget-alerts';
import { translator } from '../../../../support/render';
import { aBudget, anAlert } from '../../../../support/usage';

const translate = translator('en');
const en = translate as never;
const pt = translator('pt-BR') as never;

describe('the notification of a crossed threshold — plan 16, B-27', () => {
  it('carries the four parameters of the catalogue, written in the language of the moment', () => {
    const open = vi.fn();
    const notification = alertNotification(anAlert(), 'en', en, open);

    expect(notification).toMatchObject({
      severity: 'warning',
      messageKey: 'notification.usage.budgetAlert',
      params: { period: 'Daily', threshold: 80, spent: '$8.00', limit: '$10.00' },
    });
    expect(Object.keys(notification.params ?? {}).sort()).toEqual([
      'limit',
      'period',
      'spent',
      'threshold',
    ]);
    expect(translate('notification.usage.budgetAlert', notification.params)).toBe(
      'Daily usage budget: 80 % — $8.00 of $10.00.',
    );

    notification.actions?.[0]?.run();
    expect(open).toHaveBeenCalled();
    expect(notification.actions?.[0]?.labelKey).toBe('usage.budget.seeUsage');
  });

  it('is an error at the limit, in tokens for a budget in tokens', () => {
    const notification = alertNotification(
      anAlert({
        threshold: 100,
        spent: '1000',
        limit: '1000',
        budget: aBudget({ unit: 'tokens', period: 'month' }),
      }),
      'pt-BR',
      pt,
      () => undefined,
    );

    expect(notification.severity).toBe('error');
    expect(notification.params).toMatchObject({
      period: 'mensal',
      spent: '1.000 tokens',
      limit: '1.000 tokens',
    });
  });

  it('turns only what no device saw, and this window did not show, oldest first — S-109', () => {
    const alerts = [
      anAlert({ id: 'a3', threshold: 100 }),
      anAlert({ id: 'a2', seenAt: '2026-09-26T16:00:00.000Z' }),
      anAlert({ id: 'a1', threshold: 50 }),
      anAlert({ id: 'a0' }),
    ];

    expect(newAlerts(alerts, new Set(['a0'])).map((alert) => alert.id)).toEqual(['a1', 'a3']);
    expect(newAlerts([], new Set())).toEqual([]);
  });
});
