import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { registerClaudeEngine, unregisterClaudeEngine } from '@/engines/claude/register';
import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { usagePanels } from '@/features/usage';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import { aUsageError, usageBackend, ZONE } from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};
const RESETS = new Date(Date.now() + (2 * 60 + 10) * 60_000).toISOString();
const SEEN = '2026-09-24T16:42:00.000Z';

/** A window as the backend lists it. */
function windowOf(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'five_hour',
    status: 'allowedWarning',
    utilizationPercent: 85,
    resetsAt: RESETS,
    observedAt: SEEN,
    ...overrides,
  };
}

/** The limits panel, once on screen. */
async function limitsPanel(): Promise<HTMLElement> {
  return screen.findByRole('region', { name: t('engines.claude.usage.limitsTitle') });
}

describe("Claude's parts of the usage screen — plan 16, B-15, B-21", () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows each window with its use, its state, its reset relative and in the zone, and when it was seen — S-80', async () => {
    usageBackend({
      rateLimits: () =>
        Promise.resolve({
          applicable: true,
          windows: [
            windowOf(),
            windowOf({ kind: 'seven_day', status: 'rejected', utilizationPercent: 100 }),
          ],
        }),
    });
    mountApp('/usage');

    const panel = await limitsPanel();
    expect(
      within(panel).getByText(t('engines.claude.usage.limitsScope', { agent: 'Claude' })),
    ).toBeVisible();
    const bars = await within(panel).findAllByRole('progressbar');
    expect(bars[0]).toHaveAccessibleName(t('engines.claude.usage.windowFiveHour'));
    expect(bars[0]).toHaveAttribute('aria-valuenow', '85');
    expect(panel).toHaveTextContent(t('engines.claude.usage.statusAllowedWarning'));
    expect(panel).toHaveTextContent(t('engines.claude.usage.statusRejected'));

    const at = new Intl.DateTimeFormat('en', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: ZONE,
    }).format(Date.parse(RESETS));
    expect(panel.textContent?.replaceAll(' ', ' ')).toContain(at.replaceAll(' ', ' '));
    expect(panel).toHaveTextContent(/in 2 hr|in 130 min/);
    const seen = new Intl.DateTimeFormat('en', { timeStyle: 'short', timeZone: ZONE }).format(
      Date.parse(SEEN),
    );
    expect(panel.textContent?.replaceAll(' ', ' ')).toContain(
      t('engines.claude.usage.seenAt', { time: seen }).replaceAll(' ', ' '),
    );
  });

  it('explains an account without plan limits, never as an error — S-80', async () => {
    usageBackend({ rateLimits: () => Promise.resolve({ applicable: false, windows: [] }) });
    mountApp('/usage');

    const panel = await limitsPanel();
    expect(
      await within(panel).findByText(t('engines.claude.usage.notApplicableTitle')),
    ).toBeVisible();
    expect(within(panel).queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('says there is no reading yet, and why a read failed', async () => {
    const rateLimits = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(aUsageError('INTERNAL_ERROR', 'common.error.unexpected'))
      .mockResolvedValue({ applicable: true, windows: [] });
    usageBackend({ rateLimits });
    mountApp('/usage');
    const user = userEvent.setup();

    const panel = await limitsPanel();
    expect(await within(panel).findByText(t('common.error.unexpected'))).toBeVisible();
    await user.click(
      within(panel).getByRole('button', { name: t('engines.claude.usage.refresh') }),
    );
    expect(await within(panel).findByText(t('engines.claude.usage.noneTitle'))).toBeVisible();
  });

  it('tells a subscription account that the cost is a list-price equivalent, and leads to the limits — S-70', async () => {
    usageBackend({
      rateLimits: () => Promise.resolve({ applicable: true, windows: [windowOf()] }),
    });
    mountApp('/usage');
    const user = userEvent.setup();

    const notice = await screen.findByRole('note');
    expect(notice).toHaveTextContent(t('engines.claude.usage.subscriptionNotice'));
    await user.click(
      within(notice).getByRole('button', { name: t('engines.claude.usage.subscriptionLink') }),
    );

    await waitFor(() => {
      expect(
        (document.activeElement as HTMLElement).contains(
          screen.getByRole('region', { name: t('engines.claude.usage.limitsTitle') }),
        ),
      ).toBe(true);
    });
  });

  it('shows neither the notice nor the limits without the extension — S-70', async () => {
    unregisterClaudeEngine();
    try {
      expect(usagePanels.entries()).toEqual([]);
      usageBackend({
        rateLimits: () => Promise.resolve({ applicable: true, windows: [windowOf()] }),
      });
      mountApp('/usage');

      await screen.findByRole('group', { name: t('usage.chart.label') });
      expect(screen.queryByRole('note')).toBeNull();
      expect(
        screen.queryByRole('region', { name: t('engines.claude.usage.limitsTitle') }),
      ).toBeNull();
    } finally {
      registerClaudeEngine();
    }
  });
});
