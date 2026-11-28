import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { Device } from '@remote-claude/contracts';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { mountApp } from '../../../support/app';
import {
  DAY,
  aDevice,
  aHistory,
  anApprovedDevice,
  anError,
  devicesBackend,
} from '../../../support/devices';
import { translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The panel of the device the URL opened. */
async function openPanel(): Promise<HTMLElement> {
  return screen.findByRole('complementary', { name: t('devices.detail.label') });
}

describe('the panel of a device — plan 17, B-18', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens from the row, with the device whole, and closes back to the list', async () => {
    const device = anApprovedDevice({
      label: 'Work phone',
      displayName: 'Work phone',
      reportedName: 'SM-S918B',
    });
    devicesBackend({ devices: [device] });
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await user.click(await screen.findByRole('button', { name: 'Work phone' }));
    const panel = await openPanel();

    expect(within(panel).getByRole('heading', { level: 2, name: 'Work phone' })).toBeVisible();
    expect(within(panel).getByText('SM-S918B')).toBeVisible();
    expect(within(panel).getByText('K7M-2QX')).toBeVisible();
    expect(within(panel).getByText(t('devices.detail.reportedName'))).toBeVisible();
    expect(within(panel).getByText(t('devices.detail.approvedAt'))).toBeVisible();
    expect(within(panel).queryByText(t('devices.detail.revokedAt'))).toBeNull();
    expect(mounted.search()['device']).toBe('dev_1');

    await user.click(within(panel).getByRole('button', { name: t('devices.detail.close') }));
    await waitFor(() => {
      expect(mounted.search()['device']).toBeUndefined();
    });
  });

  it('says what the app did not report, and the deadline of a pending one with none', async () => {
    devicesBackend({
      devices: [aDevice({ model: null, osVersion: 'Android 14', pendingExpiresAt: null })],
    });

    mountApp('/devices?device=dev_1');

    const panel = await openPanel();
    expect(await within(panel).findByText(t('devices.detail.unknown'))).toBeVisible();
    expect(within(panel).getByText(t('devices.status.pending'))).toBeVisible();
    expect(within(panel).queryByText(t('devices.detail.pendingExpiresAt'))).toBeNull();
  });

  it('names the system by its platform when the app did not say it', async () => {
    devicesBackend({ devices: [anApprovedDevice({ osVersion: null, platform: 'ios' })] });

    mountApp('/devices?device=dev_1');

    const panel = await openPanel();
    const system = await within(panel).findByText(t('devices.detail.os'));
    expect(system.nextElementSibling).toHaveTextContent('iOS');
  });

  it.each<[string, Device, string]>([
    ['pending', aDevice(), 'devices.can.pending'],
    ['approved', anApprovedDevice(), 'devices.can.approved'],
    [
      'revoked',
      anApprovedDevice({ status: 'revoked', revokedAt: new Date().toISOString() }),
      'devices.can.revoked',
    ],
  ])('says what a %s device can do — S-87', async (_state, device, key) => {
    devicesBackend({ devices: [device] });

    mountApp('/devices?status=all&device=dev_1');

    const panel = await openPanel();
    expect(await within(panel).findByText(t(key))).toBeVisible();
    expect(within(panel).getByRole('heading', { name: t('devices.detail.canDo') })).toBeVisible();
  });

  it.each<[string, Partial<Device>, boolean]>([
    ['ready', {}, true],
    [
      'noToken',
      { push: { tokenPresent: false, osPermission: 'granted', lastDelivery: null } },
      true,
    ],
    [
      'osDisabled',
      { push: { tokenPresent: true, osPermission: 'denied', lastDelivery: null } },
      true,
    ],
    [
      'tokenRejected',
      {
        push: {
          tokenPresent: false,
          osPermission: 'granted',
          lastDelivery: { at: new Date().toISOString(), outcome: 'tokenRejected' },
        },
      },
      true,
    ],
    [
      'failed',
      {
        push: {
          tokenPresent: true,
          osPermission: null,
          lastDelivery: { at: new Date().toISOString(), outcome: 'failed' },
        },
      },
      true,
    ],
    ['notConfigured', {}, false],
  ])(
    'says why a notification would or would not arrive, and what to do — %s, S-88',
    async (diagnosis, overrides, pushConfigured) => {
      devicesBackend({ devices: [anApprovedDevice(overrides)], pushConfigured });

      mountApp('/devices?device=dev_1');

      const panel = await openPanel();
      expect(await within(panel).findByText(t(`devices.pushCause.${diagnosis}`))).toBeVisible();
      expect(within(panel).getByText(t(`devices.pushNext.${diagnosis}`))).toBeVisible();
      expect(within(panel).getAllByText(t(`devices.push.${diagnosis}`)).length).toBeGreaterThan(0);
    },
  );

  it('says when the last notification went, and how it ended', async () => {
    devicesBackend({
      devices: [
        anApprovedDevice({
          push: {
            tokenPresent: true,
            osPermission: 'granted',
            lastDelivery: {
              at: new Date(Date.now() - 3 * 60_000).toISOString(),
              outcome: 'delivered',
            },
          },
        }),
      ],
    });

    mountApp('/devices?device=dev_1');

    const panel = await openPanel();
    expect(
      await within(panel).findByText(
        t('devices.detail.lastDelivery', {
          when: '3 min. ago',
          outcome: t('devices.delivery.delivered'),
        }),
      ),
    ).toBeVisible();
  });

  it('lists the facts and the answers, each answer leading to its session on the trail — S-89', async () => {
    const history = vi.fn((_deviceId: string, path: string) =>
      Promise.resolve(
        path.includes('cursor=')
          ? aHistory({
              answers: [
                {
                  id: 'ans_2',
                  sessionId: 'ses_old',
                  toolName: 'Edit',
                  kind: 'file.edit',
                  decision: 'denied',
                  at: new Date(Date.now() - 2 * DAY).toISOString(),
                },
              ],
            })
          : aHistory({
              events: [
                {
                  id: 'evt_1',
                  kind: 'device.registered',
                  subjectId: 'dev_1',
                  subjectLabel: 'Pixel 8',
                  details: null,
                  at: new Date(Date.now() - 3 * DAY).toISOString(),
                },
                {
                  id: 'evt_2',
                  kind: 'device.approved',
                  subjectId: 'dev_1',
                  subjectLabel: 'Pixel 8',
                  details: null,
                  at: new Date(Date.now() - 3 * DAY).toISOString(),
                },
                {
                  id: 'evt_3',
                  kind: 'device.somethingNew',
                  subjectId: 'dev_1',
                  subjectLabel: 'Pixel 8',
                  details: null,
                  at: new Date(Date.now() - DAY).toISOString(),
                },
              ],
              answers: [
                {
                  id: 'ans_1',
                  sessionId: 'ses_42',
                  toolName: 'Bash',
                  kind: 'shell',
                  decision: 'allowed',
                  at: new Date(Date.now() - DAY).toISOString(),
                },
              ],
              nextCursor: 'c1',
            }),
      ),
    );
    devicesBackend({ devices: [anApprovedDevice()], history });
    const user = userEvent.setup();
    const mounted = mountApp('/devices?device=dev_1');

    const panel = await openPanel();
    await within(panel).findByText(t('devices.fact.registered'));
    const facts = within(panel).getAllByRole('list')[0] as HTMLElement;
    expect(
      within(facts)
        .getAllByRole('listitem')
        .map((fact) => fact.firstChild?.textContent),
    ).toEqual([
      t('devices.fact.registered'),
      t('devices.fact.approved'),
      t('devices.fact.other', { kind: 'device.somethingNew' }),
    ]);
    expect(within(panel).getByText(t('devices.history.notAttributed'))).toBeVisible();

    const links = within(panel).getAllByRole('link', { name: t('devices.history.openTrail') });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/audit?sessionId=ses_42');

    await user.click(within(panel).getByRole('button', { name: t('devices.history.loadMore') }));
    await waitFor(() => {
      expect(
        within(panel).getAllByRole('link', { name: t('devices.history.openTrail') }),
      ).toHaveLength(2);
    });
    expect(history).toHaveBeenLastCalledWith('dev_1', '/devices/dev_1/history?cursor=c1');

    await user.click(
      within(panel).getAllByRole('link', {
        name: t('devices.history.openTrail'),
      })[0] as HTMLElement,
    );
    await waitFor(() => {
      expect(mounted.path()).toBe('/audit');
    });
    expect(mounted.search()).toEqual({ sessionId: 'ses_42' });
  });

  it('says so when no answer came from the device yet, and when its history could not be read', async () => {
    let attempts = 0;
    devicesBackend({
      devices: [anApprovedDevice()],
      history: () => {
        attempts += 1;
        return attempts === 1
          ? Promise.reject(anError('INTERNAL_ERROR', 'common.error.unexpected'))
          : Promise.resolve(aHistory());
      },
    });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await openPanel();
    const alert = await within(panel).findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: t('common.action.retry') }));

    expect(await within(panel).findByText(t('devices.history.noAnswers'))).toBeVisible();
  });

  it('says what went wrong when the device itself could not be read, and tries again', async () => {
    let attempts = 0;
    devicesBackend({
      devices: [],
      device: () => {
        attempts += 1;
        return attempts === 1
          ? Promise.reject(anError('INTERNAL_ERROR', 'common.error.unexpected'))
          : Promise.resolve(anApprovedDevice());
      },
    });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const panel = await openPanel();
    const alert = await within(panel).findByRole('alert');
    expect(within(alert).getByText(t('common.error.unexpected'))).toBeVisible();
    await user.click(within(alert).getByRole('button', { name: t('common.action.retry') }));

    expect(await within(panel).findByText(t('devices.can.approved'))).toBeVisible();
  });

  it('is a drawer on a small screen, and closes back to the list', async () => {
    aViewport('phone');
    devicesBackend({ devices: [anApprovedDevice()] });
    const user = userEvent.setup();
    const mounted = mountApp('/devices?device=dev_1');

    const drawer = await screen.findByRole('dialog', { name: t('devices.detail.label') });
    expect(await within(drawer).findByText(t('devices.can.approved'))).toBeVisible();
    await user.click(within(drawer).getByRole('button', { name: t('devices.detail.close') }));

    await waitFor(() => {
      expect(mounted.search()['device']).toBeUndefined();
    });
  });

  it('has no accessibility violation', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const { container } = mountApp('/devices?device=dev_1');
    const panel = await openPanel();
    await within(panel).findByText(t('devices.history.noAnswers'));

    expect(await axe(container)).toHaveNoViolations();
  });
});
