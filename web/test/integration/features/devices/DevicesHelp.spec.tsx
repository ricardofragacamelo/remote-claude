import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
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

/** The parts of the help besides the three fixed ones, by their keys. */
const PARTS = [
  'approve',
  'browserOnly',
  'code',
  'revoke',
  'expiry',
  'inactive',
  'push',
  'recorded',
] as const;

/** An approved phone named `name`, seen `minutesAgo` ago. */
function phone(id: string, name: string, minutesAgo: number): Device {
  return anApprovedDevice({
    id,
    displayName: name,
    reportedName: name,
    lastSeenAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  });
}

/** The help panel of the screen, opened by its button. */
async function openHelp(
  user: ReturnType<typeof userEvent.setup>,
  tr: typeof t = t,
): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: tr('help.panel.open') }));
  return screen.findByRole('complementary', {
    name: tr('help.panel.title', { screen: tr('devices.screen.title') }),
  });
}

describe('the devices screen, for somebody who never saw it — plan 17, B-23', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(['en', 'pt-BR'] as const)('has every part of its help, in %s — S-106', async (locale) => {
    const tr = translator(locale);
    devicesBackend({ devices: [anApprovedDevice()] });
    const user = userEvent.setup();
    mountApp('/devices', locale);

    const help = await openHelp(user, tr);

    for (const part of ['what', 'states', 'notRecorded']) {
      expect(within(help).getByText(tr(`devices.help.${part}`))).toBeVisible();
    }
    for (const part of PARTS) {
      expect(
        within(help).getByRole('heading', { name: tr(`devices.help.${part}Heading`) }),
      ).toBeVisible();
      expect(within(help).getByText(tr(`devices.help.${part}Body`))).toBeVisible();
    }
  });

  it('lists the screen’s own shortcuts, from the registry — S-108', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const user = userEvent.setup();
    mountApp('/devices');

    const help = await openHelp(user);
    const shortcuts = within(help.querySelector('#help-shortcuts') as HTMLElement);

    for (const [command, keys] of [
      ['devices.command.focusSearch', '/'],
      ['devices.command.openDetail', 'Enter'],
      ['devices.command.rename', 'F2'],
      ['devices.command.revokeSelected', 'Delete'],
      ['devices.command.selectAll', 'Ctrl+A'],
    ] as const) {
      const description = shortcuts.getByText(t(command));
      expect(description.previousElementSibling).toHaveTextContent(keys);
    }
  });

  it('gives every icon control a name, and that name as its tooltip — S-107', async () => {
    devicesBackend({
      devices: [anApprovedDevice(), aDevice({ id: 'dev_2', displayName: 'Moto' })],
    });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await within(panel).findByText(t('devices.history.noAnswers'));
    const iconOnly = [
      ...screen.getByRole('table').querySelectorAll('button'),
      ...panel.querySelectorAll('button'),
    ].filter((button) => button.textContent === '');

    expect(iconOnly.length).toBeGreaterThanOrEqual(4);
    for (const button of iconOnly) {
      expect(button).toHaveAccessibleName();
    }

    for (const name of [
      t('devices.row.menu', { name: 'Moto' }),
      t('devices.rename.start'),
      t('devices.detail.close'),
    ]) {
      await user.hover(screen.getByRole('button', { name }));
      await waitFor(() => {
        expect(screen.getAllByRole('tooltip').map((tip) => tip.textContent)).toContain(name);
      });
      await user.unhover(screen.getByRole('button', { name }));
    }
  });

  it('focuses the search with "/", opens with Enter, renames with F2 — S-108', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1), phone('dev_2', 'Bravo', 2)] });
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.keyboard('/');
    expect(screen.getByLabelText(t('devices.toolbar.search'))).toHaveFocus();

    screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Alpha' }) }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(mounted.search()['device']).toBe('dev_1');
    });

    screen.getByRole('button', { name: 'Bravo' }).focus();
    await user.keyboard('{F2}');
    await waitFor(() => {
      expect(mounted.search()['device']).toBe('dev_2');
    });
    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    const field = await within(panel).findByLabelText(t('devices.rename.label'));
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
    expect(field).toHaveValue('Bravo');
  });

  it('renames the open device with F2 when the focus is in no row', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1)] });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await within(panel).findByText(t('devices.can.approved'));
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard('{F2}');

    expect(await within(panel).findByLabelText(t('devices.rename.label'))).toBeVisible();
  });

  it('asks to revoke the selection with Delete — or the row in focus when nothing is selected — S-108', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1), phone('dev_2', 'Bravo', 2)] });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    screen.getByRole('button', { name: 'Bravo' }).focus();
    await user.keyboard('{Delete}');
    expect(
      await screen.findByRole('dialog', { name: t('devices.revoke.titleOne', { name: 'Bravo' }) }),
    ).toBeVisible();
    await user.keyboard('{Escape}');

    await user.click(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Alpha' }) }),
    );
    screen.getByRole('button', { name: 'Bravo' }).focus();
    await user.keyboard('{Delete}');
    expect(
      await screen.findByRole('dialog', { name: t('devices.revoke.titleOne', { name: 'Alpha' }) }),
    ).toBeVisible();
  });

  it('leaves Delete to the browser when there is nothing to revoke', async () => {
    devicesBackend({ devices: [revokedNow(phone('dev_1', 'Alpha', 1))] });
    const user = userEvent.setup();
    mountApp('/devices?status=all');

    (await screen.findByRole('button', { name: 'Alpha' })).focus();
    await user.keyboard('{Delete}');

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the second step of the next pending device from the palette, never approving — S-108', async () => {
    const soon = aDevice({
      id: 'dev_2',
      displayName: 'Moto',
      pendingExpiresAt: new Date(Date.now() + 60 * 60 * 1_000).toISOString(),
    });
    devicesBackend({ devices: [aDevice(), soon, anApprovedDevice({ id: 'dev_3' })] });
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await screen.findByRole('button', { name: 'Moto' });
    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    const palette = await screen.findByRole('dialog', { name: t('palette.dialog.title') });
    await user.type(within(palette).getByRole('combobox'), 'approve the next{Enter}');

    expect(
      await screen.findByRole('dialog', { name: t('devices.approve.title', { name: 'Moto' }) }),
    ).toBeVisible();
    expect(mounted.search()).toMatchObject({ device: 'dev_2', approve: true });
    expect(post).not.toHaveBeenCalled();
  });

  it('sends a test to the one device selected, from the palette — S-108', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1), phone('dev_2', 'Bravo', 2)] });
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ outcome: 'delivered', at: new Date().toISOString() });
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.click(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Bravo' }) }),
    );
    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    const palette = await screen.findByRole('dialog', { name: t('palette.dialog.title') });
    await user.type(within(palette).getByRole('combobox'), 'test notification{Enter}');

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/devices/dev_2/test-push', {});
    });
    expect(mounted.search()['device']).toBe('dev_2');
  });

  it('runs the whole revocation from the keyboard alone — S-109', async () => {
    const alpha = phone('dev_1', 'Alpha', 1);
    const changing = changingDevices([alpha]);
    devicesBackend(changing.backend);
    const post = vi.spyOn(api, 'post').mockImplementation(() => {
      changing.set([revokedNow(alpha)]);
      return Promise.resolve({ results: [{ deviceId: 'dev_1', outcome: 'revoked' }] });
    });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.keyboard('/');
    await user.tab();
    expect(screen.getByLabelText(t('devices.toolbar.sort'))).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('checkbox', { name: t('devices.select.all') })).toHaveFocus();
    await user.tab();
    const box = screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Alpha' }) });
    expect(box).toHaveFocus();
    await user.keyboard(' ');
    expect(box).toBeChecked();
    await user.keyboard('{Delete}');

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: t('devices.revoke.keep') })).toHaveFocus();
    });
    await user.tab();
    expect(within(dialog).getByRole('button', { name: t('devices.revoke.confirm') })).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(post).toHaveBeenCalledWith('/devices/revocations', { deviceIds: ['dev_1'] });
    expect(await screen.findByText(t('devices.result.revoked', { count: 1 }))).toBeVisible();
  });

  it('has no accessibility violation with a selection, a result, the rename field and a test refused — S-109', async () => {
    const devices = [phone('dev_1', 'Alpha', 1), phone('dev_2', 'Bravo', 2)];
    devicesBackend({ devices });
    vi.spyOn(api, 'post').mockImplementation((path: string) =>
      path === '/devices/revocations'
        ? Promise.resolve({
            results: [
              {
                deviceId: 'dev_2',
                outcome: 'failed',
                error: { code: 'INTERNAL_ERROR', messageKey: 'common.error.unexpected' },
              },
            ],
          })
        : Promise.reject(
            anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', {
              reason: 'noPushToken',
            }),
          ),
    );
    const user = userEvent.setup();
    const { container } = mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(
      await screen.findByRole('checkbox', { name: t('devices.select.one', { name: 'Bravo' }) }),
    );
    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('devices.revoke.confirm'),
      }),
    );
    await screen.findByText(t('devices.result.failed', { count: 1 }));
    await user.click(screen.getByRole('checkbox', { name: t('devices.select.all') }));
    await user.click(await within(panel).findByRole('button', { name: t('devices.test.send') }));
    await within(panel).findByText(t('devices.test.noPushTokenCause'));
    await user.click(within(panel).getByRole('button', { name: t('devices.rename.start') }));
    await user.clear(within(panel).getByLabelText(t('devices.rename.label')));
    await user.keyboard('{Enter}');
    await within(panel).findByText(t('devices.rename.empty'));

    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no accessibility violation in the question about several devices — S-109', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1), aDevice({ id: 'dev_2' })] });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.click(screen.getByRole('checkbox', { name: t('devices.select.all') }));
    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    const dialog = await screen.findByRole('dialog', {
      name: t('devices.revoke.titleMany', { count: 2 }),
    });

    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('opens the help at "why a notification may not arrive" from a refused test — S-110', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    vi.spyOn(api, 'post').mockRejectedValue(
      anError('PUSH_PROVIDER_FAILED', 'devices.error.pushProviderFailed'),
    );
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await screen.findByRole('complementary', { name: t('devices.detail.label') });
    await user.click(await within(panel).findByRole('button', { name: t('devices.test.send') }));
    await user.click(
      await within(panel).findByRole('button', {
        name: t('help.learnMore.label', { topic: t('devices.help.pushHeading') }),
      }),
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(document.getElementById('help-devices-push'));
    });
  });

  it('opens the help at "what revoking does" from a batch that failed — S-110', async () => {
    devicesBackend({ devices: [phone('dev_1', 'Alpha', 1)] });
    vi.spyOn(api, 'post').mockResolvedValue({
      results: [
        {
          deviceId: 'dev_1',
          outcome: 'notFound',
          error: { code: 'NOT_FOUND', messageKey: 'common.error.notFound' },
        },
      ],
    });
    const user = userEvent.setup();
    mountApp('/devices');

    await screen.findByRole('button', { name: 'Alpha' });
    await user.click(
      screen.getByRole('checkbox', { name: t('devices.select.one', { name: 'Alpha' }) }),
    );
    await user.click(screen.getByRole('button', { name: t('devices.batch.revoke') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('devices.revoke.confirm'),
      }),
    );
    await user.click(
      await screen.findByRole('button', {
        name: t('help.learnMore.label', { topic: t('devices.help.revokeHeading') }),
      }),
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(document.getElementById('help-devices-revoke'));
    });
  });

  it('says what to do when nothing waits for approval', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    mountApp('/devices?status=pending');

    expect(await screen.findByText(t('devices.list.noPendingDescription'))).toBeVisible();
  });
});
