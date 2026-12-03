import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { navigation } from '@/shared/lib/navigation';
import { mountApp } from '../../../support/app';
import { aDevice, anApprovedDevice, anError, devicesBackend } from '../../../support/devices';
import { translator } from '../../../support/render';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};
const pixel = aDevice();
const title = t('devices.approve.title', { name: 'Pixel 8' });

/** The approval dialog of the pending device, opened from its row. */
async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: t('devices.action.approve') }));
  return screen.findByRole('dialog', { name: title });
}

describe('approving a device, in two steps — plan 17, B-19', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the code, what the device will do and for how long; cancelling approves nothing — S-90', async () => {
    devicesBackend({ devices: [pixel] });
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    const dialog = await openDialog(user);

    expect(mounted.search()).toMatchObject({ device: 'dev_1', approve: true });
    expect(within(dialog).getByText('K7M-2QX')).toBeVisible();
    expect(within(dialog).getByText(t('devices.approve.check'))).toBeVisible();
    expect(within(dialog).getByText(t('devices.approve.notSecret'))).toBeVisible();
    expect(within(dialog).getByText(t('devices.approve.canDo'))).toBeVisible();
    expect(within(dialog).getByText(t('devices.approve.until'))).toBeVisible();
    expect(
      within(dialog).getByText(
        t('devices.approve.facts', {
          hardware: 'Pixel 8 · Android 15',
          ago: 'yesterday',
          in: 'in 5 days',
        }),
      ),
    ).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.cancel') }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: title })).toBeNull();
    });
    expect(post).not.toHaveBeenCalled();
    expect(mounted.search()['approve']).toBeUndefined();
    expect(mounted.search()['device']).toBe('dev_1');
  });

  it("the row's button says the short word and is named in full; the table hides it where the list is narrow", async () => {
    devicesBackend({ devices: [pixel] });
    mountApp('/devices');

    const button = await screen.findByRole('button', { name: t('devices.action.approve') });

    expect(button).toHaveTextContent(t('devices.row.approve'));
    // The container query that drops it while the panel or the help narrows the list (S-115).
    expect(button).toHaveClass('hidden', '@xl:inline-flex');
  });

  it('closes on Escape, approving nothing, and never on a click outside it', async () => {
    devicesBackend({ devices: [pixel] });
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    const dialog = await openDialog(user);
    // The overlay takes the click — the way a second click of a double click would land.
    await userEvent.setup({ pointerEventsCheck: 0 }).click(document.body);
    expect(screen.getByRole('dialog', { name: title })).toBeVisible();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: title })).toBeNull();
    });
    expect(dialog).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    expect(mounted.search()['approve']).toBeUndefined();
  });

  it('says nothing of a deadline the server did not give', async () => {
    devicesBackend({ devices: [aDevice({ pendingExpiresAt: null })] });
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);

    expect(
      within(dialog).getByText(
        t('devices.approve.facts', {
          hardware: 'Pixel 8 · Android 15',
          ago: 'yesterday',
          in: t('devices.row.none'),
        }),
      ),
    ).toBeVisible();
  });

  it('opens from the panel too', async () => {
    devicesBackend({ devices: [pixel] });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await within(panel).findByRole('button', { name: t('devices.action.approve') }),
    );

    expect(await screen.findByRole('dialog', { name: title })).toBeVisible();
  });

  it('gives the first focus to the title, so an Enter approves nothing — S-91', async () => {
    devicesBackend({ devices: [pixel] });
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(within(dialog).getByRole('heading', { name: title })).toHaveFocus();
    });
    await user.keyboard('{Enter}');

    expect(post).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: title })).toBeVisible();
  });

  it('says the request expired, and reads the list again, when the pending device is gone — S-92', async () => {
    let listed = 0;
    const get = devicesBackend({
      list: () => {
        listed += 1;
        return Promise.resolve({ devices: listed === 1 ? [pixel] : [], pushConfigured: true });
      },
      device: () =>
        listed > 1
          ? Promise.reject(anError('NOT_FOUND', 'common.error.notFound'))
          : Promise.resolve(pixel),
    });
    vi.spyOn(api, 'post').mockRejectedValue(anError('NOT_FOUND', 'common.error.notFound'));
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('devices.approve.expired'),
    );
    expect(within(dialog).queryByRole('button', { name: t('devices.approve.confirm') })).toBeNull();
    await waitFor(() => {
      expect(get.mock.calls.filter(([path]) => path === '/devices')).toHaveLength(2);
    });
    expect(await screen.findByText(t('devices.list.emptyTitle'))).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.cancel') }));
    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    expect(await within(panel).findByText(t('devices.detail.notFoundTitle'))).toBeVisible();
  });

  it('makes one request for a double click — S-93', async () => {
    devicesBackend({ devices: [pixel] });
    let answer: (value: unknown) => void = () => undefined;
    const post = vi.spyOn(api, 'post').mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);
    await user.dblClick(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));

    expect(post).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByRole('button', { name: t('devices.approve.approving') }),
    ).toBeDisabled();
    answer(anApprovedDevice());
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: title })).toBeNull();
    });
  });

  it('says any other failure as it came, and lets the person try again', async () => {
    devicesBackend({ devices: [pixel] });
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce(anError('NETWORK_UNREACHABLE', 'common.error.offline'))
      .mockResolvedValueOnce(anApprovedDevice());
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t('common.error.offline'));

    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));
    expect(post).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: title })).toBeNull();
    });
  });

  it('asks for a fresh sign-in, comes back to the same dialog, and never approves by itself — S-140', async () => {
    devicesBackend({ devices: [pixel] });
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValue(
        anError('STEP_UP_REQUIRED', 'devices.error.stepUpRequired', { maxAgeSeconds: 120 }),
      );
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    const begin = vi
      .spyOn(authService, 'beginLogin')
      .mockResolvedValue('https://idp/authorize?max_age=120');
    const user = userEvent.setup();
    const first = mountApp('/devices?status=all');

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));

    const why = await within(dialog).findByRole('alert');
    expect(within(why).getByText(t('devices.approve.stepUpTitle'))).toBeVisible();
    expect(within(why).getByText(t('devices.error.stepUpRequired'))).toBeVisible();
    expect(within(why).getByText(t('devices.approve.stepUpReturn'))).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.signIn') }));

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('https://idp/authorize?max_age=120');
    });
    const [returnTo, , , maxAge] = begin.mock.calls[0] ?? [];
    expect(maxAge).toBe(120);
    expect(post).toHaveBeenCalledTimes(1);

    // Back from the provider: a page made anew, at the address the sign-in started from.
    first.unmount();
    post.mockClear();
    const back = mountApp(String(returnTo));

    expect(await screen.findByRole('dialog', { name: title })).toBeVisible();
    expect(back.search()).toMatchObject({ status: 'all', device: 'dev_1', approve: true });
    expect(post).not.toHaveBeenCalled();
  });

  it('falls back to five minutes when the refusal does not say how recent', async () => {
    devicesBackend({ devices: [pixel] });
    vi.spyOn(api, 'post').mockRejectedValue(
      anError('STEP_UP_REQUIRED', 'devices.error.stepUpRequired'),
    );
    vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    const begin = vi.spyOn(authService, 'beginLogin').mockResolvedValue('https://idp/authorize');
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));
    await user.click(
      await within(dialog).findByRole('button', { name: t('devices.approve.signIn') }),
    );

    await waitFor(() => {
      expect(begin).toHaveBeenCalledWith(expect.any(String), sessionStorage, fetch, 300);
    });
  });

  it('opens nothing on the way back when the device was approved meanwhile', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });

    mountApp('/devices?device=dev_1&approve=true');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    expect(await within(panel).findByText(t('devices.can.approved'))).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no accessibility violation', async () => {
    devicesBackend({ devices: [pixel] });
    const user = userEvent.setup();
    mountApp('/devices');

    const dialog = await openDialog(user);

    expect(await axe(dialog)).toHaveNoViolations();
  });
});
