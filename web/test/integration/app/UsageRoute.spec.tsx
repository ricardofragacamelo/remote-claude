import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { addDays, todayIn } from '@/features/usage/lib/usage-period';
import { mountApp } from '../../support/app';
import { translator } from '../../support/render';
import { aViewport } from '../../support/viewport';
import {
  aSeries,
  aSummary,
  anEmptySummary,
  aUsageError,
  callsTo,
  totalsOf,
  usageBackend,
  ZERO,
  ZONE,
} from '../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The card of `key`, once it is read. */
async function card(key: string): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: t('usage.card.label') });
  const heading = within(list).getByRole('heading', { name: t(key) });
  return heading.closest('li') as HTMLElement;
}

describe('Usage and cost, a screen of its own — plan 16, F2', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('the place — B-05', () => {
    it('opens at /usage, in the frame, its place lit in the navigation', async () => {
      usageBackend();
      mountApp('/usage');

      expect(
        await screen.findByRole('heading', { level: 1, name: t('usage.screen.title') }),
      ).toBeVisible();
      expect(screen.getByText(t('usage.screen.purpose'))).toBeVisible();
      expect(screen.getByRole('link', { name: t('usage.navigation.entry') })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('reproduces the tab, the period and the filters from the link alone — S-06', async () => {
      const get = usageBackend();
      mountApp('/usage?tab=folders&preset=7d&model=%5B%22model-a%22%5D&folder=%2Fsrv%2Fx');

      expect(
        await screen.findByRole('tab', { name: t('usage.tab.folders'), selected: true }),
      ).toBeVisible();
      await waitFor(() => {
        expect(callsTo(get, '/usage/breakdown')).not.toHaveLength(0);
      });
      const [asked] = callsTo(get, '/usage/breakdown');
      const today = todayIn(ZONE);
      expect(asked?.get('from')).toBe(addDays(today, -6));
      expect(asked?.get('to')).toBe(today);
      expect(asked?.get('tz')).toBe(ZONE);
      expect(asked?.getAll('model')).toEqual(['model-a']);
      expect(asked?.get('folder')).toBe('/srv/x');
      expect(asked?.get('dimension')).toBe('folder');
      expect(screen.getByLabelText(t('usage.filter.period'))).toHaveValue('7d');
    });

    it('falls back to the defaults for anything it does not know, without an error — S-06', async () => {
      const get = usageBackend();
      const mounted = mountApp('/usage?tab=bogus&preset=never&sort=x&order=up&metric=z&extra=1');

      expect(
        await screen.findByRole('tab', { name: t('usage.tab.overview'), selected: true }),
      ).toBeVisible();
      expect(mounted.search()).toMatchObject({
        tab: 'overview',
        preset: '30d',
        sort: 'cost',
        order: 'desc',
        metric: 'cost',
      });
      await waitFor(() => {
        expect(callsTo(get, '/usage/summary')[0]?.get('from')).toBe(addDays(todayIn(ZONE), -29));
      });
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  describe('the cards — B-15', () => {
    it('show the cost, the tokens, the turns and the change over the period before', async () => {
      usageBackend();
      mountApp('/usage');

      const today = await card('usage.card.today');
      expect(await within(today).findByText('$1.25')).toBeVisible();
      expect(
        within(today).getByText(t('usage.card.counts', { tokens: '9,700', turns: '4' })),
      ).toBeVisible();
      expect(within(today).getByText(t('usage.card.up', { percent: '25%' }))).toBeVisible();
    });

    it('say "new" when the period before had nothing, never an infinite percent — S-69', async () => {
      const fresh = { from: 'a', to: 'b', totals: totalsOf(), previous: ZERO };
      usageBackend({
        summary: () =>
          Promise.resolve(aSummary({ cards: { today: fresh, last7Days: fresh, month: fresh } })),
      });
      mountApp('/usage');

      const today = await card('usage.card.today');
      expect(await within(today).findByText(t('usage.card.new'))).toBeVisible();
      expect(today).not.toHaveTextContent(/Infinity|NaN/);
    });

    it('hold the shape of the cards while they load — S-66', async () => {
      usageBackend({ summary: () => new Promise(() => undefined) });
      mountApp('/usage');

      expect(await screen.findAllByLabelText(t('usage.card.loading'))).toHaveLength(3);
    });

    it('say why they failed, with the way to try again — S-66', async () => {
      const summary = vi
        .fn<() => Promise<unknown>>()
        .mockRejectedValueOnce(aUsageError('INTERNAL_ERROR', 'common.error.unexpected'))
        .mockResolvedValue(aSummary());
      usageBackend({ summary });
      mountApp('/usage');

      const failure = await screen.findByText(t('common.error.unexpected'));
      await userEvent.click(
        within(failure.closest('[role="alert"]') as HTMLElement).getByRole('button', {
          name: t('common.action.retry'),
        }),
      );
      expect(await within(await card('usage.card.today')).findByText('$1.25')).toBeVisible();
    });

    it('teach where usage comes from before the first turn, and lead to the workbench — S-66, B-22', async () => {
      usageBackend({ summary: () => Promise.resolve(anEmptySummary()) });
      const mounted = mountApp('/usage');

      expect(await screen.findByText(t('usage.empty.title'))).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: t('usage.empty.action') }));
      await waitFor(() => {
        expect(mounted.path()).toBe('/');
      });
    });
  });

  it('passes axe in the light theme and in the dark one — S-74', async () => {
    usageBackend({ series: () => Promise.resolve(aSeries()) });
    const { container } = mountApp('/usage');

    await screen.findByRole('group', { name: t('usage.chart.label') });
    expect(await axe(container)).toHaveNoViolations();

    document.documentElement.classList.add('dark');
    try {
      expect(await axe(container)).toHaveNoViolations();
    } finally {
      document.documentElement.classList.remove('dark');
    }
  });

  it('lists the cards one under the other on a phone — S-86', async () => {
    aViewport('phone');
    usageBackend();
    mountApp('/usage');

    expect(await card('usage.card.today')).toBeVisible();
  });
});
