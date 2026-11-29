import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';
import { aPage, aRow, aUsageError, callsTo, usageBackend } from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The table of a breakdown, once its rows are read. */
async function table(captionKey: string): Promise<HTMLElement> {
  return screen.findByRole('table', { name: t(captionKey) });
}

/** The `⋯` of the row named `name`, opened. */
async function openMenu(name: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: t('usage.row.menu', { name }) }));
  return screen.findByRole('menu');
}

describe('the breakdowns of the usage screen — plan 16, B-17', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows a row per folder, every column sortable, the order said by aria-sort — S-77', async () => {
    const get = usageBackend();
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();

    const folders = await table('usage.table.captionFolder');
    const row = within(folders).getByRole('row', { name: /alpha/ });
    expect(within(row).getByRole('button', { name: 'alpha' })).toHaveAttribute(
      'title',
      '/home/u/projects/alpha',
    );
    expect(row).toHaveTextContent('82%');
    expect(row).toHaveTextContent('$1.25');
    expect(
      within(folders).getByRole('columnheader', { name: t('usage.table.cost') }),
    ).toHaveAttribute('aria-sort', 'descending');

    await user.click(within(folders).getByRole('button', { name: t('usage.table.turns') }));
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ sort: 'turns', order: 'desc' });
    });
    await user.click(
      within(await table('usage.table.captionFolder')).getByRole('button', {
        name: t('usage.table.turns'),
      }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ sort: 'turns', order: 'asc' });
    });
    await user.click(
      within(await table('usage.table.captionFolder')).getByRole('button', {
        name: t('usage.table.turns'),
      }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ sort: 'turns', order: 'desc' });
    });
    await user.click(
      within(await table('usage.table.captionFolder')).getByRole('button', {
        name: t('usage.table.turns'),
      }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ sort: 'turns', order: 'asc' });
    });
    expect(
      within(await table('usage.table.captionFolder')).getByRole('columnheader', {
        name: t('usage.table.turns'),
      }),
    ).toHaveAttribute('aria-sort', 'ascending');
    await user.click(
      within(await table('usage.table.captionFolder')).getByRole('button', {
        name: t('usage.table.name'),
      }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ sort: 'name', order: 'asc' });
    });
    await waitFor(() => {
      expect(callsTo(get, '/usage/breakdown').at(-1)?.get('sort')).toBe('name');
    });
  });

  it('searches by name, into the address, without a step of the back button — S-77', async () => {
    const get = usageBackend();
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();
    await table('usage.table.captionFolder');
    const steps = mounted.router.history.length;

    await user.type(screen.getByLabelText(t('usage.table.search')), 'alp');

    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ q: 'alp' });
    });
    await waitFor(() => {
      expect(callsTo(get, '/usage/breakdown').at(-1)?.get('q')).toBe('alp');
    });
    expect(mounted.router.history.length).toBe(steps);
  });

  it('pages by the cursor, keeping the rows already read — S-77', async () => {
    const breakdown = vi.fn((path: string) =>
      Promise.resolve(
        path.includes('cursor=c2')
          ? aPage([aRow({ key: 'row-2', folder: '/srv/beta' })])
          : aPage([aRow()], { nextCursor: 'c2' }),
      ),
    );
    usageBackend({ breakdown });
    mountApp('/usage?tab=folders');
    const user = userEvent.setup();
    await table('usage.table.captionFolder');

    await user.click(screen.getByRole('button', { name: t('usage.table.more') }));

    const folders = await table('usage.table.captionFolder');
    expect(await within(folders).findByRole('button', { name: 'beta' })).toBeVisible();
    expect(within(folders).getByRole('button', { name: 'alpha' })).toBeVisible();
    expect(screen.queryByRole('button', { name: t('usage.table.more') })).toBeNull();
  });

  it('filters the screen by a folder, and opens it in the workbench — S-77', async () => {
    usageBackend();
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();

    const menu = await openMenu('alpha');
    await user.click(within(menu).getByRole('menuitem', { name: t('usage.row.filterFolder') }));
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ folder: '/home/u/projects/alpha' });
    });
    expect(
      await screen.findByRole('button', { name: t('usage.filter.remove', { filter: 'alpha' }) }),
    ).toBeVisible();

    const again = await openMenu('alpha');
    await user.click(within(again).getByRole('menuitem', { name: t('usage.row.openFolder') }));
    await waitFor(() => {
      expect(mounted.path()).toBe('/workbench');
    });
    expect(mounted.search()).toMatchObject({ folder: '/home/u/projects/alpha' });
  });

  it('opens a session by its name into the detail, and its conversation in the workbench — S-77', async () => {
    usageBackend({ breakdown: () => Promise.resolve(aPage([aRow()], { dimension: 'session' })) });
    const mounted = mountApp('/usage?tab=sessions&preset=7d');
    const user = userEvent.setup();

    const sessions = await table('usage.table.captionSession');
    const [name] = within(sessions).getAllByRole('button', { name: /model-a/ });
    await user.click(name as HTMLElement);
    await waitFor(() => {
      expect(mounted.path()).toBe('/usage/sessions/sess_1');
    });
    expect(mounted.search()).toMatchObject({ tab: 'sessions', preset: '7d' });

    const menuButton = await screen.findAllByRole('button', { name: /Actions of/ });
    await user.click(menuButton[0] as HTMLElement);
    await user.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', {
        name: t('usage.row.openConversation'),
      }),
    );
    await waitFor(() => {
      expect(mounted.path()).toBe('/workbench');
    });
    expect(mounted.search()).toMatchObject({
      folder: '/home/u/projects/alpha',
      conversation: 'conv_0123456789',
    });
  });

  it('names a conversation by its title, a short id without one, and opens its detail — S-77', async () => {
    usageBackend({
      breakdown: () =>
        Promise.resolve(
          aPage([aRow(), aRow({ key: 'row-2', title: null, conversationId: 'abcdefghijkl' })], {
            dimension: 'conversation',
          }),
        ),
    });
    const mounted = mountApp('/usage?tab=conversations');
    const user = userEvent.setup();

    const conversations = await table('usage.table.captionConversation');
    expect(within(conversations).getByRole('button', { name: 'abcdefgh' })).toHaveAttribute(
      'title',
      'abcdefghijkl',
    );
    await user.click(within(conversations).getByRole('button', { name: 'Fix the login' }));
    await waitFor(() => {
      expect(mounted.path()).toBe('/usage/conversations/claude/conv_0123456789');
    });
  });

  it('filters by a model from its row', async () => {
    usageBackend({ breakdown: () => Promise.resolve(aPage([aRow()], { dimension: 'model' })) });
    const mounted = mountApp('/usage?tab=models');
    const user = userEvent.setup();

    const models = await table('usage.table.captionModel');
    await user.click(within(models).getByRole('button', { name: 'model-a' }));
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ model: ['model-a'] });
    });
  });

  it('teaches an empty period, and offers to clear a search that left nothing — S-66', async () => {
    usageBackend({ breakdown: () => Promise.resolve(aPage([])) });
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();

    expect(await screen.findByText(t('usage.table.emptyTitle'))).toBeVisible();
    await user.type(screen.getByLabelText(t('usage.table.search')), 'zzz');
    const filtered = await screen.findByText(t('usage.table.filteredTitle'));

    await user.click(
      within(filtered.parentElement as HTMLElement).getByRole('button', {
        name: t('usage.filter.clear'),
      }),
    );
    await waitFor(() => {
      expect(mounted.search()['q']).toBeUndefined();
    });
    expect(await screen.findByText(t('usage.table.emptyTitle'))).toBeVisible();
    expect(screen.getByLabelText(t('usage.table.search'))).toHaveValue('');
  });

  it('says why the rows failed, with the way to try again — S-66', async () => {
    const breakdown = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(aUsageError('INTERNAL_ERROR', 'common.error.unexpected'))
      .mockResolvedValue(aPage());
    usageBackend({ breakdown });
    mountApp('/usage?tab=folders');
    const user = userEvent.setup();

    const failure = await screen.findByText(t('common.error.unexpected'));
    await user.click(
      within(failure.closest('[role="alert"]') as HTMLElement).getByRole('button', {
        name: t('common.action.retry'),
      }),
    );
    expect(await table('usage.table.captionFolder')).toBeVisible();
  });

  it('holds the shape of the rows while they load', async () => {
    usageBackend({ breakdown: () => new Promise(() => undefined) });
    mountApp('/usage?tab=folders');

    expect(await screen.findByRole('status', { name: t('usage.table.loading') })).toBeVisible();
  });

  it('becomes a list with the name, the cost and the turns below md — S-86', async () => {
    aViewport('phone');
    usageBackend();
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();

    const list = await screen.findByRole('list', { name: t('usage.table.listLabel') });
    expect(screen.queryByRole('table', { name: t('usage.table.captionFolder') })).toBeNull();
    const item = within(list).getByRole('button', { name: /^alpha/ });
    expect(item).toHaveTextContent('$1.25');
    expect(item).toHaveTextContent(t('usage.table.turnsCount', { turns: '4' }));

    await user.click(item);
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ folder: '/home/u/projects/alpha' });
    });
  });

  it('says "not reported" for the cost of an agent that reports none, never $0.00', async () => {
    usageBackend({
      breakdown: () =>
        Promise.resolve(
          aPage([
            aRow({
              engine: 'other',
              totals: { turns: 1, tokens: {}, costUsd: null, unknownCostTurns: 1 },
              averageCostUsd: null,
              cacheHitPercent: null,
            }),
          ]),
        ),
    });
    mountApp('/usage?tab=folders');

    const folders = await table('usage.table.captionFolder');
    const row = within(folders).getByRole('row', { name: /alpha/ });
    expect(within(row).getAllByText(/not reported/)).toHaveLength(2);
    expect(row).toHaveTextContent(t('usage.table.none'));
  });

  it('offers the same actions by a right click on the row — B-17', async () => {
    usageBackend();
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();

    const folders = await table('usage.table.captionFolder');
    fireEvent.contextMenu(within(folders).getByRole('row', { name: /alpha/ }));
    const menu = await screen.findByRole('menu', { name: t('usage.row.menu', { name: 'alpha' }) });
    await user.click(within(menu).getByRole('menuitem', { name: t('usage.row.openFolder') }));

    await waitFor(() => {
      expect(mounted.path()).toBe('/workbench');
    });
  });
});
