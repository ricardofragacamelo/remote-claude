import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { mountApp } from '../../../support/app';
import { anEmptyTrail } from '../../../support/audit-trail';
import { translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';

const t = translator('en');

const VIEW = {
  id: '01JF0000000000000000000V01',
  name: 'denied today',
  filters: { decision: ['denied'], preset: 'today' },
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
};

/** The trail empty, and the views the server keeps. */
function serve(views: unknown[]) {
  vi.spyOn(api, 'get').mockImplementation((path: string) =>
    Promise.resolve(
      path.startsWith('/audit/views')
        ? { views, limit: 50 }
        : (anEmptyTrail(path) ?? { entries: [], events: [], nextCursor: null }),
    ),
  );
}

function mount(url = '/audit') {
  const mounted = mountApp(url);
  return { ...mounted, search: () => mounted.router.state.location.search };
}

async function openMenu(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: t('audit.views.menu') }));
}

/** The saved views of the trail — plan 14, B-23, S-99…S-105. */
describe('the saved views of the trail', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue({
      accessToken: 'a',
      userId: 'auth|42',
      expiresAt: Date.now() + 900_000,
      idToken: null,
    });
    aViewport('desktop');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('saves the filters on screen under a name, and keeps the view in the URL — S-99', async () => {
    serve([]);
    const post = vi.spyOn(api, 'post').mockResolvedValue(VIEW);
    const user = userEvent.setup();
    const mounted = mount('/audit?decision=denied&open=01JF0000000000000000000001');

    await openMenu(user);
    expect(await screen.findByText(t('audit.views.none'))).toBeVisible();
    await user.click(screen.getByRole('menuitem', { name: t('audit.views.save') }));
    const name = await screen.findByLabelText(t('audit.views.name'));
    await waitFor(() => expect(name).toHaveFocus());
    await user.type(name, '  denied today ');
    await user.click(screen.getByRole('button', { name: t('audit.views.confirmSave') }));

    await waitFor(() => expect(mounted.search()).toMatchObject({ view: VIEW.id }));
    expect(post).toHaveBeenCalledWith('/audit/views', {
      name: 'denied today',
      filters: { decision: ['denied'] },
      requestKey: expect.any(String),
    });
  });

  it('a blank name sends nothing, and cancel closes the field', async () => {
    serve([]);
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.save') }));
    await user.click(await screen.findByRole('button', { name: t('audit.views.confirmSave') }));
    await user.click(screen.getByRole('button', { name: t('audit.views.cancel') }));

    expect(post).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(t('audit.views.name'))).toBeNull();
  });

  it('opens a view: its filters become the search — S-99', async () => {
    serve([VIEW]);
    const user = userEvent.setup();
    const mounted = mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: VIEW.name }));

    await waitFor(() =>
      expect(mounted.search()).toEqual({ decision: ['denied'], preset: 'today', view: VIEW.id }),
    );
  });

  it('renames a view — S-105', async () => {
    serve([VIEW]);
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ ...VIEW, name: 'refused' });
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.rename') }));
    const name = await screen.findByLabelText(t('audit.views.name'));
    await user.clear(name);
    await user.type(name, 'refused');
    await user.click(screen.getByRole('button', { name: t('audit.views.confirmRename') }));

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(`/audit/views/${VIEW.id}`, { name: 'refused' }),
    );
  });

  it('deletes with no question, and the undo of the toast saves it again — S-105', async () => {
    serve([VIEW]);
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    const post = vi.spyOn(api, 'post').mockResolvedValue(VIEW);
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.delete') }));
    expect(remove).toHaveBeenCalledWith(`/audit/views/${VIEW.id}`);
    await user.click(await screen.findByRole('button', { name: t('audit.views.undo') }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/audit/views', {
        name: VIEW.name,
        filters: VIEW.filters,
        requestKey: expect.any(String),
      }),
    );
  });

  it('says why a write failed — a name taken — S-100', async () => {
    serve([VIEW]);
    vi.spyOn(api, 'post').mockRejectedValue(
      new AppError('AUDIT_VIEW_NAME_TAKEN', 'audit.error.viewNameTaken', 'trace-1', {
        name: 'denied today',
      }),
    );
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.save') }));
    await user.type(await screen.findByLabelText(t('audit.views.name')), 'denied today');
    await user.click(screen.getByRole('button', { name: t('audit.views.confirmSave') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('audit.error.viewNameTaken', { name: 'denied today' }),
    );
  });

  it('an undo that failed says why', async () => {
    serve([VIEW]);
    vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    vi.spyOn(api, 'post').mockRejectedValue(
      new AppError('AUDIT_VIEW_LIMIT_REACHED', 'audit.error.viewLimitReached', 'trace-2', {
        limit: 50,
      }),
    );
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.delete') }));
    await user.click(await screen.findByRole('button', { name: t('audit.views.undo') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('audit.error.viewLimitReached', { limit: 50 }),
    );
  });

  it('a save sent twice while the first travels is one request — S-103', async () => {
    serve([]);
    let answer: (view: unknown) => void = () => undefined;
    const post = vi
      .spyOn(api, 'post')
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.save') }));
    await user.type(await screen.findByLabelText(t('audit.views.name')), 'mine');
    await user.click(screen.getByRole('button', { name: t('audit.views.confirmSave') }));
    await user.click(screen.getByRole('button', { name: t('audit.views.confirmSave') }));
    answer(VIEW);

    // Only the saves of the view count: the shell around may post its own (its log) meanwhile.
    const saves = () => post.mock.calls.filter(([path]) => path === '/audit/views');
    await waitFor(() => expect(saves()).toHaveLength(2));
    const keys = saves().map(([, body]) => (body as { requestKey: string }).requestKey);
    expect(keys[0]).toBe(keys[1]);
  });

  it('a rename or a delete that failed says why, and the view stays', async () => {
    serve([VIEW]);
    const refused = new AppError('AUDIT_VIEW_NOT_FOUND', 'audit.error.viewNotFound', 'trace-3');
    vi.spyOn(api, 'patch').mockRejectedValue(refused);
    vi.spyOn(api, 'delete').mockRejectedValue(refused);
    const user = userEvent.setup();
    mount();

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.rename') }));
    await user.type(await screen.findByLabelText(t('audit.views.name')), '!');
    await user.click(screen.getByRole('button', { name: t('audit.views.confirmRename') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('audit.error.viewNotFound'));

    await openMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: t('audit.views.delete') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('audit.error.viewNotFound'));
  });
});
