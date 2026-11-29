import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { AppError } from '@/shared/api/errors';
import { notify } from '@/shared/lib/notify';
import { logger } from '@/shared/logging/logger';
import { ALERT_POLL_MS, ALERT_WINDOW_MS, alertNotification, newAlerts } from '../lib/budget-alerts';
import { usageKeys } from '../lib/usage-keys';
import { fetchBudgetAlerts, markAlertSeen } from '../services/budget.service';
import type { BudgetAlert } from '../types/budget';

/**
 * The budget alerts, wherever the person is (plan 16, B-27): each threshold crossed and not seen on
 * any device becomes one notification — a toast, kept in the centre's history — with the way to the
 * budgets, and is then marked seen, so another device does not show it again (S-109). Asked every
 * minute while the window is visible, and again on every `turn.completed` observed — the reads of
 * usage are taken down by it (`useUsageRefresh`).
 *
 * Mounted once by the shell, for somebody signed in.
 *
 * @param openBudgets the budgets tab of the usage screen
 */
export function useBudgetAlerts(openBudgets: () => void): void {
  const { t, i18n } = useTranslation();
  const [since] = useState(() => new Date(Date.now() - ALERT_WINDOW_MS).toISOString());
  const shown = useRef(new Set<string>());
  const open = useRef(openBudgets);
  const { data } = useQuery<readonly BudgetAlert[], AppError>({
    queryKey: usageKeys.alerts(),
    queryFn: () => fetchBudgetAlerts(since),
    refetchInterval: ALERT_POLL_MS,
    retry: false,
  });

  useLayoutEffect(() => {
    open.current = openBudgets;
  });

  useEffect(() => {
    for (const alert of newAlerts(data ?? [], shown.current)) {
      shown.current.add(alert.id);
      notify(
        alertNotification(alert, i18n.language, t, () => {
          open.current();
        }),
      );
      markAlertSeen(alert.id).catch((error: unknown) => {
        logger.warn(
          { op: 'usage.alerts', alertId: alert.id, err: error },
          'an alert stayed unseen',
        );
      });
    }
  }, [data, i18n.language, t]);
}
