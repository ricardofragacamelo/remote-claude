import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { Device } from '@remote-claude/contracts';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { mountApp } from '../../../support/app';
import {
  aDevice,
  anApprovedDevice,
  anError,
  changingDevices,
  devicesBackend,
  revokedNow,
} from '../../../support/devices';
import { translator } from '../../../support/render';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

const CONSEQUENCES = [
  'devices.revoke.connections',
  'devices.revoke.stopDeciding',
  'devices.revoke.signIn',
  'devices.revoke.irreversible',
  'devices.revoke.reinstall',
];

/** An approved phone named `name`, seen `minutesAgo` ago — so the default order is the given one. */
function phone(id: string, name: string, minutesAgo: number): Device {
  return anApprovedDevice({
    id,
    displayName: name,
    reportedName: name,
    lastSeenAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  });
}

/** `POST /devices/revocations`, answering `results` — and the backend then lists `after`. */
function revocations(
  results: readonly { deviceId: string; outcome: string; error?: object }[],
  onPost: () => void = () => undefined,
): ReturnType<typeof vi.spyOn> {
  return vi.spyOn(api, 'post').mockImplementation((path: string) => {
    if (path !== '/devices/revocations') return new Promise(() => undefined);
    onPost();
    return Promise.resolve({ results });
  });
}

/** The row of the device named `name`. */
function rowOf(name: string): HTMLElement {
  return screen.getByRole('button', { name }).closest('tr') as HTMLElement;
}

describe('revoking and refusing devices — plan 17, B-20', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('names the device, says every consequence, and gives the first focus to the way out — S-94', async () => {
    const pixel = anApprovedDevice();
    const changing = changingDevices([pixel]);
    devicesBackend(changing.backend);
    const post = revocations([{ deviceId: 'dev_1', outcome: 'revoked' }], () => {
      changing.set([revokedNow(pixel)]);
    });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await within(panel).findByRole('button', { name: t('devices.action.revoke') }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t('devices.revoke.titleOne', { name: 'Pixel 8' }),
    });

    for (const key of CONSEQUENCES) {
      expect(within(dialog).getByText(t(key))).toBeVisible();
    }
    expect(
      within(dialog).getByText(
        t('devices.revoke.item', { name: 'Pixel 8', fate: t('devices.revoke.fateApproved') }),
      ),
    ).toBeVisible();
    const keep = within(dialog).getByRole('button', { name: t('devices.revoke.keep') });
    await waitFor(() => {
      expect(keep).toHaveFocus();
    });

    await user.click(keep);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(post).not.toHaveBeenCalled();

    await user.click(within(panel).getByRole('button', { name: t('devices.action.revoke') }));
    const again = await screen.findByRole('dialog');
    await user.click(within(again).getByRole('button', { name: t('devices.revoke.confirm') }));

    expect(post).toHaveBeenCalledWith('/devices/revocations', { deviceIds: ['dev_1'] });
    expect(await screen.findByText(t('devices.result.revoked', { count: 1 }))).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await within(panel).findByText(t('devices.can.revoked'))).toBeVisible();
    expect(within(panel).queryByRole('button', { name: t('devices.action.revoke') })).toBeNull();
  });

  it('closes on Escape, revoking nothing', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await within(panel).findByRole('button', { name: t('devices.action.revoke') }),
    );
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('opens the same question from the row’s menu and from its context menu', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Pixel 8', 1), phone('dev_2', 'Old tablet', 2)] });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Old tablet' });
    await user.click(
      within(rowOf('Old tablet')).getByRole('button', {
        name: t('devices.row.menu', { name: 'Old tablet' }),
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('devices.action.revoke') }));
    const fromMenu = await screen.findByRole('dialog', {
      name: t('devices.revoke.titleOne', { name: 'Old tablet' }),
    });
    await user.click(within(fromMenu).getByRole('button', { name: t('devices.revoke.keep') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.contextMenu(rowOf('Pixel 8'));
    const menu = await screen.findByRole('menu', {
      name: t('devices.row.menu', { name: 'Pixel 8' }),
    });
    expect(within(menu).queryByRole('menuitem', { name: t('devices.action.refuse') })).toBeNull();
    await user.click(within(menu).getByRole('menuitem', { name: t('devices.action.revoke') }));

    expect(
      await screen.findByRole('dialog', {
        name: t('devices.revoke.titleOne', { name: 'Pixel 8' }),
      }),
    ).toBeVisible();
  });

  it('selects by box, by Shift and by Ctrl+A, and revokes the selection in one batch, per item — S-95', async () => {
    const devices = [
      phone('dev_1', 'Alpha', 1),
      phone('dev_2', 'Bravo', 2),
      phone('dev_3', 'Charlie', 3),
      phone('dev_4', 'Delta', 4),
    ];
    const gone = revokedNow(phone('dev_5', 'Echo', 5));
    const changing = changingDevices([...devices, gone]);
    devicesBackend(changing.backend);
    const post = revocations(
      devices.map((device) => ({ deviceId: device.id, outcome: 'revoked' })),
      () => {
        changing.set([...devices.map(revokedNow), gone]);
      },
    );
    const user = userEvent.setup();
    mountApp('/devices?status=all');

    await screen.findByRole('button', { name: 'Alpha' });
    expect(within(rowOf('Echo')).queryByRole('checkbox')).toBeNull();

    await user.click(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Alpha' }) }),
    );
    await user.keyboard('{Shift>}');
    await user.click(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Charlie' }) }),
    );
    await user.keyboard('{/Shift}');
    const bar = screen.getByRole('toolbar', { name: t('devices.batch.label', { count: 3 }) });
    expect(within(bar).getByText(t('devices.batch.count', { count: 3 }))).toBeVisible();
    expect(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Bravo' }) }),
    ).toBeChecked();

    screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Delta' }) }).focus();
    await user.keyboard('{Control>}a{/Control}');
    expect(
      await screen.findByRole('toolbar', { name: t('devices.batch.label', { count: 4 }) }),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: t('devices.select.all') })).toBeChecked();

    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    const dialog = await screen.findByRole('dialog', {
      name: t('devices.revoke.titleMany', { count: 4 }),
    });
    const listed = within(within(dialog).getByRole('list', { name: t('devices.revoke.list') }))
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(listed).toEqual(
      ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name) =>
        t('devices.revoke.item', { name, fate: t('devices.revoke.fateApproved') }),
      ),
    );
    await user.click(within(dialog).getByRole('button', { name: t('devices.revoke.confirm') }));

    expect(post).toHaveBeenCalledWith('/devices/revocations', {
      deviceIds: ['dev_1', 'dev_2', 'dev_3', 'dev_4'],
    });
    const result = await screen.findByRole('status', {
      name: (_name, element) =>
        element.textContent?.includes(t('devices.result.revoked', { count: 4 })) === true,
    });
    expect(within(result).queryByText(t('devices.result.failed', { count: 0 }))).toBeNull();
    await waitFor(() => {
      expect(screen.queryByRole('toolbar', { name: /./ })).toBeNull();
    });

    await user.click(within(result).getByRole('button', { name: t('devices.result.dismiss') }));
    expect(screen.queryByText(t('devices.result.revoked', { count: 4 }))).toBeNull();
  });

  it('clears the selection from the bar, and the header box selects and unselects every row shown', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1), phone('dev_2', 'Bravo', 2)] });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    const all = screen.getByRole('checkbox', { name: t('devices.select.all') });
    await user.click(all);
    expect(
      screen.getByRole('toolbar', { name: t('devices.batch.label', { count: 2 }) }),
    ).toBeVisible();
    await user.click(all);
    expect(screen.queryByRole('toolbar', { name: /./ })).toBeNull();

    await user.click(all);
    await user.click(screen.getByRole('button', { name: t('devices.batch.clear') }));
    expect(screen.queryByRole('toolbar', { name: /./ })).toBeNull();
  });

  it('says which failed and why, without hiding the one that passed — S-96', async () => {
    const devices = [
      phone('dev_1', 'Alpha', 1),
      phone('dev_2', 'Bravo', 2),
      phone('dev_3', 'Charlie', 3),
    ];
    const changing = changingDevices(devices);
    devicesBackend(changing.backend);
    revocations(
      [
        { deviceId: 'dev_1', outcome: 'revoked' },
        {
          deviceId: 'dev_2',
          outcome: 'notFound',
          error: { code: 'NOT_FOUND', messageKey: 'common.error.notFound' },
        },
        {
          deviceId: 'dev_3',
          outcome: 'failed',
          error: { code: 'INTERNAL_ERROR', messageKey: 'common.error.unexpected' },
        },
      ],
      () => {
        changing.set([revokedNow(devices[0] as Device), devices[2] as Device]);
      },
    );
    const user = userEvent.setup();
    mountApp('/devices?status=all');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.click(screen.getByRole('checkbox', { name: t('devices.select.all') }));
    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('devices.revoke.confirm') }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(t('devices.result.revoked', { count: 1 }))).toBeVisible();
    expect(within(alert).getByText(t('devices.result.failed', { count: 2 }))).toBeVisible();
    const failed = within(within(alert).getByRole('list', { name: t('devices.result.failedList') }))
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(failed).toEqual([
      t('devices.result.failedItem', { name: 'Bravo', reason: t('common.error.notFound') }),
      t('devices.result.failedItem', { name: 'Charlie', reason: t('common.error.unexpected') }),
    ]);
    expect(within(alert).getByText(t('devices.result.failedNext'))).toBeVisible();
    await waitFor(() => {
      expect(within(rowOf('Alpha')).getByText(t('devices.status.revoked'))).toBeVisible();
    });
    expect(within(rowOf('Charlie')).getByText(t('devices.status.approved'))).toBeVisible();
  });

  it('keeps the question open, and says why, when the whole request is refused — nothing revoked', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    vi.spyOn(api, 'post').mockRejectedValue(anError('INVALID_INPUT', 'common.error.invalidInput'));
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await within(panel).findByRole('button', { name: t('devices.action.revoke') }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('devices.revoke.confirm') }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('common.error.invalidInput'),
    );
    expect(within(panel).getByText(t('devices.can.approved'))).toBeVisible();
    expect(screen.queryByText(t('devices.result.revoked', { count: 0 }))).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: t('devices.revoke.keep') }));
    await user.click(within(panel).getByRole('button', { name: t('devices.action.revoke') }));
    expect(within(await screen.findByRole('dialog')).queryByRole('alert')).toBeNull();
  });

  it('asks before refusing a pending device, and says reinstalling comes back as a new one — S-97', async () => {
    const pixel = aDevice();
    const changing = changingDevices([pixel]);
    devicesBackend(changing.backend);
    const post = revocations([{ deviceId: 'dev_1', outcome: 'revoked' }], () => {
      changing.set([revokedNow(pixel)]);
    });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Pixel 8' });
    await user.click(
      within(rowOf('Pixel 8')).getByRole('button', {
        name: t('devices.row.menu', { name: 'Pixel 8' }),
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('devices.action.refuse') }));

    const dialog = await screen.findByRole('dialog', {
      name: t('devices.revoke.titleRefuseOne', { name: 'Pixel 8' }),
    });
    expect(within(dialog).getByText(t('devices.revoke.descriptionRefuse'))).toBeVisible();
    expect(within(dialog).getByText(t('devices.revoke.reinstall'))).toBeVisible();
    expect(
      within(dialog).getByText(
        t('devices.revoke.item', { name: 'Pixel 8', fate: t('devices.revoke.fatePending') }),
      ),
    ).toBeVisible();
    expect(post).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole('button', { name: t('devices.revoke.confirmRefuse') }),
    );
    expect(post).toHaveBeenCalledWith('/devices/revocations', { deviceIds: ['dev_1'] });
    // Refused, it is no longer active: the default filter no longer shows it.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Pixel 8' })).toBeNull();
    });
  });

  it('refuses from the panel too, and asks about several pending ones as a refusal', async () => {
    devicesBackend({
      devices: [aDevice(), aDevice({ id: 'dev_2', displayName: 'Moto', reportedName: 'Moto' })],
    });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await within(panel).findByRole('button', { name: t('devices.action.refuse') }),
    );
    expect(
      await screen.findByRole('dialog', {
        name: t('devices.revoke.titleRefuseOne', { name: 'Pixel 8' }),
      }),
    ).toBeVisible();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('checkbox', { name: t('devices.select.all') }));
    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    expect(
      await screen.findByRole('dialog', {
        name: t('devices.revoke.titleRefuseMany', { count: 2 }),
      }),
    ).toBeVisible();
  });

  it('has no accessibility violation in the question — S-109', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await within(panel).findByRole('button', { name: t('devices.action.revoke') }),
    );
    const dialog = await screen.findByRole('dialog');

    expect(await axe(dialog)).toHaveNoViolations();
  });
});
