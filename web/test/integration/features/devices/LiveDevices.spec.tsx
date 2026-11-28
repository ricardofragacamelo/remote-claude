import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Device } from '@remote-claude/contracts';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { PendingDevicesStatusItem } from '@/features/devices';
import { useNotifications } from '@/features/notifications';
import { api } from '@/shared/api/api';
import { mountApp } from '../../../support/app';
import {
  DAY,
  aDevice,
  anApprovedDevice,
  changingDevices,
  devicesBackend,
} from '../../../support/devices';
import { renderRouted, translator } from '../../../support/render';

const t = translator('en');
const HOUR = 60 * 60 * 1_000;
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** An approved phone named `name`, seen `minutesAgo` ago. */
function phone(id: string, name: string, minutesAgo: number): Device {
  return anApprovedDevice({
    id,
    displayName: name,
    reportedName: name,
    lastSeenAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  });
}

/** The names of the devices the list shows, top to bottom. */
function shownNames(): string[] {
  return within(screen.getByRole('table', { name: t('devices.list.title') }))
    .queryAllByRole('button')
    .filter((button) => button.hasAttribute('data-device-open'))
    .map((button) => button.textContent ?? '');
}

/** Lets `ms` go by — the polls that fall in it run, and their answers land. */
async function elapse(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** Whether the page is on screen, as the browser tells it — and tells the query cache. */
function pageIs(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
}

/** How many times the list was asked for. */
function listReads(get: ReturnType<typeof devicesBackend>): number {
  return get.mock.calls.filter(([path]) => path === '/devices').length;
}

describe('the list, alive — plan 17, B-22', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    pageIs('visible');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows a phone registered meanwhile at the next poll, at the end, announced, moving nothing — S-102', async () => {
    const alpha = phone('dev_1', 'Alpha', 1);
    const bravo = phone('dev_2', 'Bravo', 2);
    const changing = changingDevices([alpha, bravo]);
    devicesBackend(changing.backend);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    expect(shownNames()).toEqual(['Alpha', 'Bravo']);

    // Bravo is seen again — it would sort first — and a pending phone registers: pinned first.
    changing.set([
      alpha,
      { ...bravo, lastSeenAt: new Date().toISOString() },
      aDevice({ id: 'dev_9' }),
    ]);
    await elapse(10_000);

    await waitFor(() => {
      expect(shownNames()).toEqual(['Alpha', 'Bravo', 'Pixel 8']);
    });
    const notice = screen.getByRole('status', {
      name: (_name, element) =>
        element.textContent?.includes(t('devices.live.arrived', { count: 1 })) === true,
    });

    await user.click(within(notice).getByRole('button', { name: t('devices.live.settle') }));
    expect(shownNames()).toEqual(['Pixel 8', 'Bravo', 'Alpha']);
    expect(screen.queryByText(t('devices.live.arrived', { count: 1 }))).toBeNull();
  });

  it('takes the order again when the person changes the view', async () => {
    const changing = changingDevices([phone('dev_1', 'Alpha', 1)]);
    devicesBackend(changing.backend);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    changing.set([phone('dev_1', 'Alpha', 1), aDevice({ id: 'dev_9' })]);
    await elapse(10_000);
    await screen.findByText(t('devices.live.arrived', { count: 1 }));

    await user.click(
      within(screen.getByRole('group', { name: t('devices.filter.label') })).getByRole('button', {
        name: t('devices.filter.all'),
      }),
    );
    await waitFor(() => {
      expect(screen.queryByText(t('devices.live.arrived', { count: 1 }))).toBeNull();
    });
    expect(shownNames()).toEqual(['Pixel 8', 'Alpha']);
  });

  it('stops reading with the tab hidden, and reads again as it comes back — S-103', async () => {
    const get = devicesBackend({ devices: [phone('dev_1', 'Alpha', 1)] });
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await elapse(10_000);
    await waitFor(() => {
      expect(listReads(get)).toBeGreaterThanOrEqual(2);
    });

    pageIs('hidden');
    const hiddenAt = listReads(get);
    await elapse(70_000);
    expect(listReads(get)).toBe(hiddenAt);

    pageIs('visible');
    await waitFor(() => {
      expect(listReads(get)).toBe(hiddenAt + 1);
    });
    await elapse(10_000);
    await waitFor(() => {
      expect(listReads(get)).toBeGreaterThan(hiddenAt + 1);
    });
  });

  it('keeps an action’s answer over a poll that left before it — S-105', async () => {
    const pixel = anApprovedDevice();
    let answerPoll: (value: unknown) => void = () => undefined;
    let polls = 0;
    devicesBackend({
      device: () => Promise.resolve(pixel),
      list: () => {
        polls += 1;
        return polls === 1
          ? Promise.resolve({ devices: [pixel], pushConfigured: true })
          : new Promise((resolve) => {
              answerPoll = resolve;
            });
      },
    });
    const renamed = { ...pixel, label: 'Work phone', displayName: 'Work phone' };
    vi.spyOn(api, 'patch').mockResolvedValue(renamed);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    // A poll leaves, and hangs.
    await elapse(10_000);
    await waitFor(() => {
      expect(polls).toBe(2);
    });

    await user.click(await within(panel).findByRole('button', { name: t('devices.rename.start') }));
    const field = within(panel).getByLabelText(t('devices.rename.label'));
    await user.clear(field);
    await user.type(field, 'Work phone{Enter}');
    expect(await screen.findByRole('button', { name: 'Work phone' })).toBeVisible();

    // The poll answers with the list as it was before the rename.
    await act(async () => {
      answerPoll({ devices: [pixel], pushConfigured: true });
      await Promise.resolve();
    });

    expect(screen.getByRole('button', { name: 'Work phone' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pixel 8' })).toBeNull();
  });

  it('keeps the selection and an open question through a poll — S-105', async () => {
    const alpha = phone('dev_1', 'Alpha', 1);
    const changing = changingDevices([alpha, phone('dev_2', 'Bravo', 2)]);
    devicesBackend(changing.backend);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.click(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Alpha' }) }),
    );
    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    const dialog = await screen.findByRole('dialog', {
      name: t('devices.revoke.titleOne', { name: 'Alpha' }),
    });

    changing.set([
      { ...alpha, displayName: 'Alpha renamed elsewhere' },
      phone('dev_2', 'Bravo', 2),
    ]);
    await elapse(10_000);

    expect(dialog).toBeVisible();
    expect(
      within(dialog).getByText(
        t('devices.revoke.item', { name: 'Alpha', fate: t('devices.revoke.fateApproved') }),
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: t('devices.revoke.keep') }));
    expect(
      screen.getByRole('checkbox', {
        name: t('devices.select.one', { name: 'Alpha renamed elsewhere' }),
      }),
    ).toBeChecked();
  });
});

describe('the pending notice outside the screen — plan 17, B-22', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('badges the navigation and lists the device in the centre, which leads to its approval; both go once it is approved — S-104', async () => {
    const pixel = aDevice({
      pendingExpiresAt: new Date(Date.now() + 6 * DAY + HOUR).toISOString(),
    });
    const changing = changingDevices([pixel]);
    devicesBackend(changing.backend);
    const approved = anApprovedDevice({ approvedAt: new Date().toISOString() });
    const post = vi.spyOn(api, 'post').mockImplementation(() => {
      changing.set([approved]);
      return Promise.resolve(approved);
    });
    const user = userEvent.setup();
    const mounted = mountApp('/about');

    const link = await screen.findByRole('link', { name: /Devices/ });
    expect(
      await within(link).findByLabelText(t('devices.badge.label', { count: 1 })),
    ).toBeInTheDocument();

    act(() => {
      useNotifications.getState().setCenterOpen(true);
    });
    const notices = await screen.findByRole('list', { name: t('devices.notice.label') });
    await user.click(
      within(notices).getByRole('button', {
        name: t('devices.notice.waitingExpires', { name: 'Pixel 8', in: 'in 6 days' }),
      }),
    );

    await waitFor(() => {
      expect(mounted.path()).toBe('/devices');
    });
    expect(mounted.search()).toMatchObject({ device: 'dev_1', approve: true });
    expect(useNotifications.getState().centerOpen).toBe(false);
    const dialog = await screen.findByRole('dialog', {
      name: t('devices.approve.title', { name: 'Pixel 8' }),
    });
    expect(post).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));

    await waitFor(() => {
      expect(screen.queryByLabelText(t('devices.badge.label', { count: 1 }))).toBeNull();
    });
    act(() => {
      useNotifications.getState().setCenterOpen(true);
    });
    await screen.findByRole('heading', { name: t('notifications.center.title') });
    expect(screen.queryByRole('list', { name: t('devices.notice.label') })).toBeNull();
  });

  it('says a waiting device with no deadline without one', async () => {
    devicesBackend({ devices: [aDevice({ pendingExpiresAt: null })] });
    mountApp('/about');

    act(() => {
      useNotifications.getState().setCenterOpen(true);
    });
    const notices = await screen.findByRole('list', { name: t('devices.notice.label') });
    expect(
      within(notices).getByRole('button', {
        name: t('devices.notice.waiting', { name: 'Pixel 8' }),
      }),
    ).toBeVisible();
  });

  it('shows nothing in the navigation before the sign-in, nor when nothing waits', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    mountApp('/about');

    const link = await screen.findByRole('link', { name: t('navigation.entry.devices') });
    await screen.findByRole('heading', { level: 1 });
    expect(within(link).queryByLabelText(/./)).toBeNull();
  });

  it('counts the waiting ones in the status bar, leading to them; nothing when none waits — S-104', async () => {
    devicesBackend({ devices: [aDevice(), aDevice({ id: 'dev_2' })] });
    const user = userEvent.setup();
    const routed = renderRouted(<PendingDevicesStatusItem />);

    const item = await screen.findByRole('button', {
      name: t('devices.badge.label', { count: 2 }),
    });
    await user.click(item);

    await waitFor(() => {
      expect(routed.path()).toBe('/devices');
    });
    expect(routed.search()).toMatchObject({ status: 'pending' });
  });

  it('is not in the status bar when nothing waits', async () => {
    const get = devicesBackend({ devices: [anApprovedDevice()] });
    renderRouted(<PendingDevicesStatusItem />);

    await waitFor(() => {
      expect(get).toHaveBeenCalledWith('/devices');
    });
    expect(screen.queryByRole('button')).toBeNull();
  });
});
