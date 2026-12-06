import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { aDecisionPayload, aProjectedPayload } from '../../support/decisions';
import { listedEngines } from '../../support/engines';
import { mountApp } from '../../support/app';
import { translator } from '../../support/render';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The frame's own reads, and the box's. Anything else never answers. */
function aBackend(): void {
  vi.spyOn(api, 'get').mockImplementation(((path: string) => {
    if (path === '/workspaces/open-folders') return Promise.resolve({ folders: [] });
    if (path === '/decisions?status=open') {
      return Promise.resolve({
        items: [aDecisionPayload('d1', { title: 'Ship it?' }), aProjectedPayload('r1')],
        open: 2,
        nextCursor: null,
      });
    }
    if (path.startsWith('/decisions?status=recent')) {
      return Promise.resolve({ items: [], open: 2, nextCursor: null });
    }
    if (path === '/decisions/d1')
      return Promise.resolve(aDecisionPayload('d1', { title: 'Ship it?' }));
    const engines = listedEngines(path);
    return engines === undefined ? new Promise(() => undefined) : Promise.resolve(engines);
  }) as never);
  vi.spyOn(api, 'post').mockResolvedValue(undefined as never);
}

describe('the decision box, a screen of its own — plan 31, B-13, B-15, D-17', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists what waits at /decisions, its place lit in the navigation with the count', async () => {
    aBackend();
    mountApp('/decisions');

    expect(await screen.findByText('Ship it?')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: t('decisions.screen.title') }),
    ).toBeVisible();
    const entry = screen.getByRole('link', { name: new RegExp(t('decisions.navigation.entry')) });
    expect(entry).toHaveAttribute('aria-current', 'page');
    expect(
      await screen.findByLabelText(t('decisions.screen.badge', { count: 2 })),
    ).toHaveTextContent('2');
  });

  it('opens one decision by its link, and the session of a request in its folder', async () => {
    aBackend();
    const user = userEvent.setup();
    const app = mountApp('/decisions/d1');

    expect(await screen.findByText('Ship it?')).toBeInTheDocument();
    app.router.history.push('/decisions');
    await user.click(await screen.findByRole('button', { name: t('decisions.card.openSession') }));

    expect(app.path()).toBe('/workbench');
    expect(app.search()).toMatchObject({ folder: '/srv/app', session: 'ses-1' });
  });
});
