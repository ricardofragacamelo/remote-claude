import type { TFunction } from 'i18next';

import type { Notification } from '@/shared/lib/notify';
import { amountText } from './budget-view';
import type { BudgetAlert, BudgetPeriod } from '../types/budget';

/** How far back an alert can still be new: the longest period, and a day of margin. */
export const ALERT_WINDOW_MS = 32 * 24 * 60 * 60 * 1000;

/** How often the alerts are asked again while the window is visible (B-27). */
export const ALERT_POLL_MS = 60_000;

/** How the period of an alert is written in its sentence — keys named in full for the i18n check. */
const PERIODS: Readonly<Record<BudgetPeriod, string>> = {
  day: 'usage.budget.alertDay',
  month: 'usage.budget.alertMonth',
};

/**
 * The notification of a crossed threshold (B-27): "Daily usage budget: 80 % — $8.00 of $10.00",
 * in the key and the four parameters the server's catalogue takes for it — short values only, the
 * history keeps nothing else. Crossing the limit itself is an error; a threshold before it, a
 * warning.
 */
export function alertNotification(
  alert: BudgetAlert,
  locale: string,
  t: TFunction,
  openBudgets: () => void,
): Notification {
  const { unit, period } = alert.budget;

  return {
    severity: alert.threshold >= 100 ? 'error' : 'warning',
    messageKey: 'notification.usage.budgetAlert',
    params: {
      period: t(PERIODS[period]),
      threshold: alert.threshold,
      spent: amountText(alert.spent, unit, locale, t),
      limit: amountText(alert.limit, unit, locale, t),
    },
    actions: [{ labelKey: 'usage.budget.seeUsage', run: openBudgets }],
  };
}

/** The alerts not seen on any device yet, oldest first — each one toast, in the order it happened. */
export function newAlerts(
  alerts: readonly BudgetAlert[],
  shown: ReadonlySet<string>,
): readonly BudgetAlert[] {
  return alerts.filter((alert) => alert.seenAt === null && !shown.has(alert.id)).reverse();
}
