import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { mountApp } from '../../support/app';
import { DAY, aDevice, anApprovedDevice, anError, devicesBackend } from '../../support/devices';
import { translator } from '../../support/render';
import { aViewport } from '../../support/viewport';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

const pixel = aDevice();
const tablet = anApprovedDevice({
  id: 'dev_2',
  displayName: 'Old tablet',
  reportedName: 'Old tablet',
  model: 'Galaxy Tab S9',
  lastSeenAt: new Date(Date.now() - 60_000).toISOString(),
  registeredAt: new Date(Date.now() - 40 * DAY).toISOString(),
});
const gone = anApprovedDevice({
  id: 'dev_3',
  displayName: 'Broken phone',
  reportedName: 'Broken phone',
  model: 'Moto G',
  status: 'revoked',
  revokedAt: new Date(Date.now() - DAY).toISOString(),
});

/** The names of the devices the list shows, top to bottom — each one the button that opens it. */
function shownNames(): string[] {
  const table = screen.getByRole('table', { name: t('devices.list.title') });
  return within(table)
    .queryAllByRole('button')
    .filter((button) => button.hasAttribute('data-device-open'))
    .map((button) => button.textContent ?? '');
}

/** The filter chip of `key`. */
function chip(key: string): HTMLElement {
  return within(screen.getByRole('group', { name: t('devices.filter.label') })).getByRole(
    'button',
    { name: t(key) },
  );
}

describe('Devices, a screen of its own — plan 06, B-29; plan 17, F2', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('the place — B-16', () => {
    it('lists the devices at /devices, in the frame, its place lit in the navigation — 06 · S-138', async () => {
      devicesBackend({ devices: [pixel] });

      mountApp('/devices');

      expect(await screen.findByRole('button', { name: 'Pixel 8' })).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 1, name: t('devices.screen.title') }),
      ).toBeVisible();
      expect(screen.getByRole('link', { name: t('navigation.entry.devices') })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('is not a section of Settings — 06 · S-138', async () => {
      devicesBackend();
      const mounted = mountApp('/settings/devices');

      await waitFor(() => {
        expect(mounted.router.state.location.pathname).toBe('/settings/appearance');
      });
      expect(screen.queryByRole('group', { name: t('devices.filter.label') })).toBeNull();
    });

    it('reproduces the filter, the search and the open panel from the link alone — S-77', async () => {
      devicesBackend({
        devices: [
          pixel,
          tablet,
          aDevice({ id: 'dev_4', displayName: 'Moto', reportedName: 'Moto', model: 'Moto G' }),
        ],
      });

      mountApp('/devices?status=pending&q=pixel&device=dev_1');

      const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
      expect(await within(panel).findByRole('heading', { name: 'Pixel 8' })).toBeVisible();
      expect(chip('devices.filter.pending')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText(t('devices.toolbar.search'))).toHaveValue('pixel');
      expect(shownNames()).toEqual(['Pixel 8']);
      expect(
        within(screen.getByRole('table')).getByRole('button', { name: 'Pixel 8' }),
      ).toHaveAttribute('aria-expanded', 'true');
      expect(within(screen.getByRole('table')).queryByText('Moto')).toBeNull();
      expect(within(screen.getByRole('table')).queryByText('Old tablet')).toBeNull();
    });

    it('falls back to the defaults for anything it does not know, without an error — S-78', async () => {
      devicesBackend({ devices: [pixel, tablet] });

      const mounted = mountApp('/devices?status=bogus&sort=nope&q=%20%20&approve=true&extra=1');

      expect(await screen.findByRole('button', { name: 'Pixel 8' })).toBeVisible();
      expect(chip('devices.filter.active')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText(t('devices.toolbar.sort'))).toHaveValue('lastSeen');
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(mounted.search()).toMatchObject({ status: 'active', sort: 'lastSeen' });
      expect(mounted.search()['approve']).toBeUndefined();
    });

    it('opens a panel that says the device is gone, with the way back, for a device that no longer exists — S-79', async () => {
      devicesBackend({ devices: [pixel] });
      const user = userEvent.setup();
      const mounted = mountApp('/devices?device=gone');

      const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
      expect(await within(panel).findByText(t('devices.detail.notFoundTitle'))).toBeVisible();
      await user.click(within(panel).getByRole('button', { name: t('devices.detail.back') }));

      await waitFor(() => {
        expect(mounted.search()['device']).toBeUndefined();
      });
      expect(screen.queryByRole('complementary', { name: t('devices.detail.label') })).toBeNull();
    });

    it('is reached from the navigation, and replaces the minimal list there — S-80', async () => {
      devicesBackend({ devices: [pixel] });
      const user = userEvent.setup();
      const mounted = mountApp('/about');

      await user.click(await screen.findByRole('link', { name: t('navigation.entry.devices') }));

      await waitFor(() => {
        expect(mounted.path()).toBe('/devices');
      });
      expect(await screen.findByRole('group', { name: t('devices.filter.label') })).toBeVisible();
      expect(screen.getByRole('table', { name: t('devices.list.title') })).toBeVisible();
    });

    it('is reached from the palette — S-80', async () => {
      devicesBackend({ devices: [pixel] });
      const user = userEvent.setup();
      const mounted = mountApp('/about');
      await screen.findByRole('heading', { level: 1 });

      await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
      const dialog = await screen.findByRole('dialog', { name: t('palette.dialog.title') });
      await user.type(
        within(dialog).getByRole('combobox'),
        `${t('navigation.entry.devices')}{Enter}`,
      );

      await waitFor(() => {
        expect(mounted.path()).toBe('/devices');
      });
    });
  });

  describe('the list — B-17', () => {
    it('holds the place of the rows while loading — S-81', async () => {
      devicesBackend({ list: () => new Promise(() => undefined) });

      mountApp('/devices');

      const loading = await screen.findByRole('status', { name: t('devices.list.loading') });
      expect(loading.children).toHaveLength(6);
    });

    it('says what went wrong, translated, and tries again — S-81, 06 · S-152', async () => {
      let attempts = 0;
      devicesBackend({
        devices: [pixel],
        list: () => {
          attempts += 1;
          return attempts === 1
            ? Promise.reject(anError('NETWORK_UNREACHABLE', 'common.error.offline'))
            : Promise.resolve({ devices: [pixel], pushConfigured: true });
        },
      });
      const user = userEvent.setup();
      mountApp('/devices');

      const alert = await screen.findByRole('alert');
      expect(within(alert).getByText(t('common.error.offline'))).toBeVisible();
      await user.click(within(alert).getByRole('button', { name: t('common.action.retry') }));

      expect(await screen.findByRole('button', { name: 'Pixel 8' })).toBeVisible();
    });

    it('teaches the next step when there is no device, and "learn more" opens the help at it — S-81, 06 · S-152, S-153', async () => {
      devicesBackend();
      const user = userEvent.setup();
      mountApp('/devices');

      await screen.findByText(t('devices.list.emptyTitle'));
      expect(screen.getByText(t('devices.list.emptyDescription'))).toBeVisible();
      await user.click(
        screen.getByRole('button', {
          name: t('help.learnMore.label', { topic: t('help.topic.devices') }),
        }),
      );

      const help = await screen.findByRole('complementary', {
        name: t('help.panel.title', { screen: t('devices.screen.title') }),
      });
      expect(within(help).getByText(t('devices.help.what'))).toBeVisible();
      await waitFor(() => {
        expect(document.activeElement).toBe(document.getElementById('help-what'));
      });
    });

    it('shows active devices by default and narrows by state and text together; nothing found offers to clear — S-82', async () => {
      devicesBackend({ devices: [pixel, tablet, gone] });
      const user = userEvent.setup();
      const mounted = mountApp('/devices');

      await screen.findByRole('button', { name: 'Pixel 8' });
      expect(shownNames()).toEqual(['Pixel 8', 'Old tablet']);

      await user.click(chip('devices.filter.revoked'));
      await waitFor(() => {
        expect(shownNames()).toEqual(['Broken phone']);
      });

      await user.click(chip('devices.filter.all'));
      await user.type(screen.getByLabelText(t('devices.toolbar.search')), 'galaxy');
      await waitFor(() => {
        expect(shownNames()).toEqual(['Old tablet']);
      });
      await waitFor(() => {
        expect(mounted.search()).toMatchObject({ status: 'all', q: 'galaxy' });
      });

      await user.click(chip('devices.filter.pending'));
      expect(await screen.findByText(t('devices.list.filteredTitle'))).toBeVisible();
      expect(screen.queryByText(t('devices.list.emptyTitle'))).toBeNull();

      await user.click(screen.getByRole('button', { name: t('devices.list.clearFilters') }));
      await waitFor(() => {
        expect(shownNames()).toEqual(['Pixel 8', 'Old tablet']);
      });
      expect(screen.getByLabelText(t('devices.toolbar.search'))).toHaveValue('');
      expect(mounted.search()['q']).toBeUndefined();
    });

    it('puts back in the field the search the back button returns to', async () => {
      devicesBackend({ devices: [pixel, tablet] });
      const user = userEvent.setup();
      const mounted = mountApp('/devices?q=pixel');

      await screen.findByRole('button', { name: 'Pixel 8' });
      await user.click(chip('devices.filter.all'));
      const field = screen.getByLabelText(t('devices.toolbar.search'));
      await user.clear(field);
      await user.type(field, 'tab');
      await waitFor(() => {
        expect(mounted.search()['q']).toBe('tab');
      });

      mounted.router.history.back();

      await waitFor(() => {
        expect(screen.getByLabelText(t('devices.toolbar.search'))).toHaveValue('pixel');
      });
      expect(shownNames()).toEqual(['Pixel 8']);

      void mounted.router.navigate({ to: '/devices', search: { status: 'all', sort: 'lastSeen' } });
      await waitFor(() => {
        expect(screen.getByLabelText(t('devices.toolbar.search'))).toHaveValue('');
      });
    });

    it('narrows to the inactive and to the approved ones', async () => {
      const idle = anApprovedDevice({ id: 'dev_5', displayName: 'Drawer phone', inactive: true });
      devicesBackend({ devices: [pixel, tablet, idle] });
      const user = userEvent.setup();
      mountApp('/devices?status=inactive');

      await waitFor(() => {
        expect(shownNames()).toEqual(['Drawer phone']);
      });
      await user.click(chip('devices.filter.approved'));
      await waitFor(() => {
        expect(shownNames()).toEqual(['Old tablet', 'Drawer phone']);
      });
    });

    it('pins pending first in the default order, and sorts by name and by registration — S-83', async () => {
      const older = aDevice({
        id: 'dev_6',
        displayName: 'Another pending',
        lastSeenAt: new Date(Date.now() - 3 * DAY).toISOString(),
        registeredAt: new Date(Date.now() - 3 * DAY).toISOString(),
      });
      devicesBackend({ devices: [tablet, older, pixel] });
      const user = userEvent.setup();
      const mounted = mountApp('/devices');

      await screen.findByRole('button', { name: 'Pixel 8' });
      // Pending first, each group by last access, newest first.
      expect(shownNames()).toEqual(['Pixel 8', 'Another pending', 'Old tablet']);

      await user.selectOptions(screen.getByLabelText(t('devices.toolbar.sort')), 'name');
      await waitFor(() => {
        expect(shownNames()).toEqual(['Another pending', 'Old tablet', 'Pixel 8']);
      });
      expect(mounted.search()['sort']).toBe('name');

      await user.selectOptions(screen.getByLabelText(t('devices.toolbar.sort')), 'registered');
      await waitFor(() => {
        expect(shownNames()).toEqual(['Pixel 8', 'Another pending', 'Old tablet']);
      });
    });

    it('counts down to a pending deadline, and says so urgently on its last day — S-84', async () => {
      const lastDay = aDevice({
        id: 'dev_7',
        displayName: 'Hurry',
        pendingExpiresAt: new Date(Date.now() + 5 * 60 * 60 * 1_000).toISOString(),
      });
      devicesBackend({ devices: [pixel, lastDay] });

      mountApp('/devices');

      const table = await screen.findByRole('table');
      expect(
        await within(table).findByText(t('devices.status.pendingExpires', { in: 'in 5 days' })),
      ).toBeVisible();
      expect(
        within(table).getByText(t('devices.status.pendingLastDay', { in: 'in 4 hr.' })),
      ).toBeVisible();
    });

    it('becomes cards below md, with no table at all — S-85', async () => {
      const viewport = aViewport('phone');
      devicesBackend({ devices: [pixel, tablet] });

      mountApp('/devices');

      const cards = await screen.findByRole('list', { name: t('devices.list.title') });
      expect(within(cards).getAllByRole('listitem')).toHaveLength(2);
      expect(screen.queryByRole('table')).toBeNull();

      viewport.desktop();
      expect(await screen.findByRole('table', { name: t('devices.list.title') })).toBeVisible();
    });

    it('shows each column of the table, the connected dot and the inactive chip', async () => {
      const idle = anApprovedDevice({
        id: 'dev_8',
        displayName: 'Drawer phone',
        inactive: true,
        connected: true,
        model: null,
        osVersion: null,
        locale: 'en',
        lastSeenAt: new Date(Date.now() - 45 * DAY).toISOString(),
      });
      devicesBackend({ devices: [idle] });

      mountApp('/devices');

      const row = (await screen.findByRole('button', { name: 'Drawer phone' })).closest('tr');
      expect(row).not.toBeNull();
      const cells = within(row as HTMLElement);
      expect(cells.getByText(t('devices.row.connected'))).toBeInTheDocument();
      expect(cells.getByText(t('devices.status.inactive', { ago: '45 days ago' }))).toBeVisible();
      expect(
        cells.getByText(
          t('devices.row.platform', { platform: 'Android', appVersion: idle.appVersion }),
        ),
      ).toBeVisible();
      expect(cells.getByText(t('devices.locale.en'))).toBeVisible();
      expect(cells.getByText(t('devices.push.ready'))).toBeVisible();
      for (const column of [
        'device',
        'status',
        'lastSeen',
        'push',
        'app',
        'locale',
        'approvedAt',
      ]) {
        expect(
          screen.getByRole('columnheader', { name: t(`devices.column.${column}`) }),
        ).toBeVisible();
      }
    });

    it('has no accessibility violation, on the list and on the cards', async () => {
      devicesBackend({ devices: [pixel, tablet, gone] });
      const { container, unmount } = mountApp('/devices?status=all');
      await screen.findByRole('button', { name: 'Pixel 8' });

      expect(await axe(container)).toHaveNoViolations();
      unmount();

      aViewport('phone');
      const phone = mountApp('/devices?status=all');
      await screen.findByRole('list', { name: t('devices.list.title') });
      expect(await axe(phone.container)).toHaveNoViolations();
    });
  });

  it('approves a device through its second step — 06 · S-138, S-90', async () => {
    devicesBackend({ devices: [pixel] });
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(anApprovedDevice({ approvedAt: new Date().toISOString() }));
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await user.click(await screen.findByRole('button', { name: t('devices.action.approve') }));
    const dialog = await screen.findByRole('dialog', {
      name: t('devices.approve.title', { name: 'Pixel 8' }),
    });
    await user.click(within(dialog).getByRole('button', { name: t('devices.approve.confirm') }));

    expect(post).toHaveBeenCalledWith('/devices/dev_1/approval', {});
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(mounted.search()['approve']).toBeUndefined();
    const row = screen.getByRole('button', { name: 'Pixel 8' }).closest('tr') as HTMLElement;
    expect(within(row).getByText(t('devices.status.approved'))).toBeVisible();
  });
});
