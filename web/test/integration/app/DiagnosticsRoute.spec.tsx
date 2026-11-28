import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { mountApp } from '../../support/app';
import { translator } from '../../support/render';

const t = translator('en');
const ptBR = translator('pt-BR');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The sub-navigation between the two screens of "Logs and diagnostics". */
async function subNavigation(): Promise<HTMLElement> {
  return screen.findByRole('navigation', { name: t('diagnostics.nav.label') });
}

describe('Logs and diagnostics — plan 06, B-30; plan 18, B-07', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    vi.spyOn(api, 'get').mockImplementation(() => new Promise(() => undefined));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens the health for /diagnostics, with the connection and the round trip — S-04, S-139', async () => {
    const app = mountApp('/diagnostics');

    expect(
      await screen.findByRole('heading', { level: 1, name: t('diagnostics.health.title') }),
    ).toBeVisible();
    expect(app.path()).toBe('/diagnostics/health');
    expect(screen.getByText(t('diagnostics.connection.title'))).toBeVisible();
    expect(screen.getByRole('button', { name: t('diagnostics.ping.action') })).toBeVisible();
    expect(screen.getByRole('link', { name: t('navigation.entry.diagnostics') })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens the logs at their own address, the navigation still lit — S-04', async () => {
    mountApp('/diagnostics/logs?level=warn&traceId=t1');

    expect(
      await screen.findByRole('heading', { level: 1, name: t('diagnostics.logs.title') }),
    ).toBeVisible();
    expect(screen.getByText(t('diagnostics.logs.purpose'))).toBeVisible();
    expect(screen.queryByRole('button', { name: t('diagnostics.ping.action') })).toBeNull();
    expect(screen.queryByText(/could not be read and was left out/)).toBeNull();
    expect(screen.getByRole('link', { name: t('navigation.entry.diagnostics') })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('walks between the two screens by their own links, the active one marked — D-08', async () => {
    const user = userEvent.setup();
    const app = mountApp('/diagnostics/health');
    const nav = await subNavigation();

    expect(within(nav).getByRole('link', { name: t('diagnostics.nav.health') })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(within(nav).getByRole('link', { name: t('diagnostics.nav.logs') }));

    await screen.findByRole('heading', { level: 1, name: t('diagnostics.logs.title') });
    expect(app.path()).toBe('/diagnostics/logs');
    expect(
      within(await subNavigation()).getByRole('link', { name: t('diagnostics.nav.logs') }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('says, translated, which filters of the link it left out, and opens with the rest — S-05', async () => {
    const app = mountApp('/diagnostics/logs?level=verbose&from=2026-02-30&traceId=t1');

    const warning = await screen.findByText(
      t('diagnostics.logs.dropped', { names: 'level, from' }),
    );

    expect(warning).toHaveAttribute('role', 'status');
    expect(
      screen.getByRole('heading', { level: 1, name: t('diagnostics.logs.title') }),
    ).toBeVisible();
    expect(app.router.state.matches.at(-1)?.search).toMatchObject({ traceId: 't1' });
  });

  it('says it in the visitor’s language — S-05', async () => {
    mountApp('/diagnostics/logs?levels=loud', 'pt-BR');

    expect(
      await screen.findByText(ptBR('diagnostics.logs.dropped', { names: 'levels' })),
    ).toHaveAttribute('role', 'status');
  });

  it.each(['/diagnostics/health', '/diagnostics/logs?level=verbose'])(
    'has no accessibility violation at %s',
    async (href) => {
      const { container } = mountApp(href);
      await subNavigation();
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toBeVisible();
      });

      expect(await axe(container)).toHaveNoViolations();
    },
  );
});
