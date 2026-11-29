import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { BudgetStatusItem, useBudgetAlerts } from '@/features/usage';
import { ALERT_POLL_MS } from '@/features/usage/lib/budget-alerts';
import { api } from '@/shared/api/api';
import { wsClient } from '@/shared/api/ws';
import { onNotify } from '@/shared/lib/notify';
import type { Notification } from '@/shared/lib/notify';
import { logger } from '@/shared/logging/logger';
import { mountApp } from '../../../support/app';
import { providers, render, renderRouted, translator } from '../../../support/render';
import {
  aBudget,
  aBudgetStatus,
  anAlert,
  aStanding,
  budgetsBackend,
  callsTo,
  usageBackend,
} from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

const DAILY = aBudget();
const MONTHLY = aBudget({ id: 'bud_2', period: 'month', limit: '100.00' });
const WITHOUT = aBudget({ id: 'bud_3', scope: 'folder', folder: '/srv/x', period: 'month' });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the budgets in the status bar — plan 16, B-27, S-110', () => {
  it("shows today's spend and the tightest budget by icon and colour, every budget in the tooltip, and opens the tab", async () => {
    budgetsBackend(
      [DAILY, MONTHLY, WITHOUT],
      aBudgetStatus([
        aStanding({ budgetId: 'bud_2', spent: '30.00', percent: 30, state: 'within' }),
        aStanding(),
      ]),
    );
    const routed = renderRouted(<BudgetStatusItem />);
    const user = userEvent.setup();

    const item = await screen.findByRole('button', {
      name: t('usage.budgetStatus.label', {
        today: '$8.00',
        name: 'Daily budget',
        percent: 80,
        state: t('usage.budget.stateNear'),
      }),
    });
    expect(item).toHaveTextContent('$8.00');
    expect(item).toHaveTextContent(t('usage.budgetStatus.percent', { percent: 80 }));
    const icon = item.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon?.getAttribute('class')).toContain('text-warning');

    await user.hover(item);
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent(t('usage.budgetStatus.today', { today: '$8.00' }));
    expect(tooltip).toHaveTextContent('Daily budget: 80 % — $8.00 of $10.00 (Near the limit)');
    expect(tooltip).toHaveTextContent('Monthly budget: 30 % — $30.00 of $100.00 (Within)');
    expect(tooltip).toHaveTextContent('Monthly budget for /srv/x');

    await user.click(item);
    await waitFor(() => {
      expect(routed.path()).toBe('/usage');
    });
    expect(routed.search()).toMatchObject({ tab: 'budgets' });
  });

  it('is not there while there is no budget', async () => {
    const get = budgetsBackend([], aBudgetStatus([], '3.000000'));
    render(<BudgetStatusItem />);

    await waitFor(() => {
      expect(callsTo(get, '/usage/budgets/status')).toHaveLength(1);
    });
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the alerts as notifications — plan 16, B-27', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  it('toasts each new alert once, keeps it in the centre, marks it seen, and leads to the budgets', async () => {
    usageBackend({
      alerts: () =>
        Promise.resolve({
          alerts: [
            anAlert(),
            anAlert({ id: 'alert_0', threshold: 50, seenAt: '2026-09-26T14:00:00.000Z' }),
          ],
        }),
    });
    const post = vi
      .spyOn(api, 'post')
      .mockImplementation((path: string, body: unknown) =>
        Promise.resolve(
          path === '/notifications'
            ? { id: 'n1', count: 1, createdAt: 'x', readAt: null, ...(body as object) }
            : anAlert({ seenAt: '2026-09-26T16:00:00.000Z' }),
        ),
      );
    const mounted = mountApp('/rules');
    const user = userEvent.setup();

    const message = await screen.findByText('Daily usage budget: 80 % — $8.00 of $10.00.');
    const toasts = message.closest('li') as HTMLElement;
    expect(screen.queryByText(/50 %/)).toBeNull();
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/usage/alerts/alert_1/seen', {});
    });
    expect(post).not.toHaveBeenCalledWith('/usage/alerts/alert_0/seen', {});
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith(
        '/notifications',
        expect.objectContaining({
          messageKey: 'notification.usage.budgetAlert',
          params: { period: 'Daily', threshold: 80, spent: '$8.00', limit: '$10.00' },
        }),
      );
    });

    await user.click(within(toasts).getByRole('button', { name: t('usage.budget.seeUsage') }));
    await waitFor(() => {
      expect(mounted.path()).toBe('/usage');
    });
    expect(mounted.search()).toMatchObject({ tab: 'budgets' });
  });

  it('asks the alerts again once a turn ends', async () => {
    const listeners: ((frame: never) => void)[] = [];
    const real = wsClient.onSessionFrame.bind(wsClient);
    vi.spyOn(wsClient, 'onSessionFrame').mockImplementation((listener) => {
      listeners.push(listener as never);
      return real(listener);
    });
    const get = usageBackend();
    mountApp('/rules');
    await waitFor(() => {
      expect(callsTo(get, '/usage/alerts')).toHaveLength(1);
    });
    expect(callsTo(get, '/usage/alerts')[0]?.get('since')).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    for (const each of listeners) {
      each({
        v: 1,
        id: 'f1',
        kind: 'event',
        type: 'turn.completed',
        sessionId: 's1',
        seq: 1,
        ts: '',
        payload: {},
      } as never);
    }

    await waitFor(() => {
      expect(callsTo(get, '/usage/alerts')).toHaveLength(2);
    });
  });
});

describe('the alerts hook — plan 16, B-27, S-109', () => {
  it('asks every minute, never shows an alert twice, and keeps going when one cannot be marked seen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const told: Notification[] = [];
      const stop = onNotify((notification) => told.push(notification));
      const get = vi.spyOn(api, 'get').mockResolvedValue({ alerts: [anAlert()] });
      vi.spyOn(api, 'post').mockRejectedValue(new Error('offline'));
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
      const open = vi.fn();

      const { unmount } = renderHook(
        () => {
          useBudgetAlerts(open);
        },
        { wrapper: providers() },
      );

      await waitFor(() => {
        expect(told).toHaveLength(1);
      });
      await waitFor(() => {
        expect(warn).toHaveBeenCalledWith(
          expect.objectContaining({ op: 'usage.alerts', alertId: 'alert_1' }),
          expect.any(String),
        );
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(ALERT_POLL_MS + 10);
      });
      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2);
      });
      expect(told).toHaveLength(1);

      told[0]?.actions?.[0]?.run();
      expect(open).toHaveBeenCalled();
      unmount();
      stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
