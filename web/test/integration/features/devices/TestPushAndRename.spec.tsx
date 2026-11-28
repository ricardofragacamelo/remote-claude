import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { mountApp } from '../../../support/app';
import {
  aDevice,
  anApprovedDevice,
  anError,
  changingDevices,
  devicesBackend,
} from '../../../support/devices';
import { translator } from '../../../support/render';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The panel of the device the URL opened. */
function panel(): Promise<HTMLElement> {
  return screen.findByRole('complementary', { name: t('devices.detail.label') });
}

/** `POST /devices/:id/test-push`, answering `answer` — anything else never answers. */
function testPush(answer: () => Promise<unknown>): ReturnType<typeof vi.spyOn> {
  return vi
    .spyOn(api, 'post')
    .mockImplementation((path: string) =>
      path.endsWith('/test-push') ? answer() : new Promise(() => undefined),
    );
}

describe('the test notification — plan 17, B-21', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says a delivery went, and what to check on the phone — S-98', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const post = testPush(() =>
      Promise.resolve({ outcome: 'delivered', at: new Date().toISOString() }),
    );
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.test.send') }));

    expect(post).toHaveBeenCalledWith('/devices/dev_1/test-push', {});
    const status = await within(open).findByRole('status');
    expect(within(status).getByText(t('devices.test.deliveredCause'))).toBeVisible();
    expect(within(status).getByText(t('devices.test.deliveredNext'))).toBeVisible();
  });

  it.each([
    [
      'notApproved',
      anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', { reason: 'notApproved' }),
      'devices.test.notApprovedCause',
      'devices.test.notApprovedNext',
    ],
    [
      'noPushToken',
      anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', { reason: 'noPushToken' }),
      'devices.test.noPushTokenCause',
      'devices.test.noPushTokenNext',
    ],
    [
      'tokenRejected',
      anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', { reason: 'tokenRejected' }),
      'devices.test.tokenRejectedCause',
      'devices.test.tokenRejectedNext',
    ],
    [
      'appTooOld',
      anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', { reason: 'appTooOld' }),
      'devices.test.appTooOldCause',
      'devices.test.appTooOldNext',
    ],
    [
      'an unknown reason',
      anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', { reason: 'later' }),
      'devices.error.notReachable',
      'devices.test.unknownNext',
    ],
    [
      'the provider failing (502)',
      anError('PUSH_PROVIDER_FAILED', 'devices.error.pushProviderFailed', { delivery: 'failed' }),
      'devices.error.pushProviderFailed',
      'devices.test.providerFailedNext',
    ],
    [
      'no push credential (503)',
      anError('SERVICE_UNAVAILABLE', 'devices.error.pushNotConfigured'),
      'devices.error.pushNotConfigured',
      'devices.test.notConfiguredNext',
    ],
  ])('says the cause and the next step of %s — S-98', async (_case, error, cause, next) => {
    devicesBackend({ devices: [anApprovedDevice()] });
    testPush(() => Promise.reject(error));
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.test.send') }));

    const alert = await within(open).findByRole('alert');
    expect(within(alert).getByText(t(cause))).toBeVisible();
    expect(within(alert).getByText(t(next))).toBeVisible();
  });

  it('says any other failure as it came', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    testPush(() => Promise.reject(anError('NOT_FOUND', 'common.error.notFound')));
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.test.send') }));

    expect(await within(open).findByRole('alert')).toHaveTextContent(t('common.error.notFound'));
    // Nothing was spent: it can be sent again at once.
    expect(within(open).getByRole('button', { name: t('devices.test.send') })).toBeEnabled();
  });

  it('offers no test to a device that is not approved', async () => {
    devicesBackend({ devices: [aDevice()] });
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await within(open).findByText(t('devices.can.pending'));
    expect(within(open).queryByRole('button', { name: t('devices.test.send') })).toBeNull();
  });

  it('counts down to the next test after a send, and sends only once meanwhile — S-99', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    devicesBackend({ devices: [anApprovedDevice()] });
    const post = testPush(() =>
      Promise.resolve({ outcome: 'delivered', at: new Date().toISOString() }),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.test.send') }));

    const waiting = await within(open).findByRole('button', {
      name: t('devices.test.wait', { seconds: 30 }),
    });
    expect(waiting).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(
      within(open).getByRole('button', { name: t('devices.test.wait', { seconds: 20 }) }),
    ).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(within(open).getByRole('button', { name: t('devices.test.send') })).toBeEnabled();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('waits what a 429 says — S-99', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    testPush(() =>
      Promise.reject(
        anError('RATE_LIMITED', 'common.error.rateLimited', {
          scope: 'testPush',
          retryAfterSeconds: 12,
        }),
      ),
    );
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.test.send') }));

    const alert = await within(open).findByRole('alert');
    expect(within(alert).getByText(t('devices.test.rateLimitedCause'))).toBeVisible();
    expect(
      within(alert).getByText(t('devices.test.rateLimitedNext', { seconds: 12 })),
    ).toBeVisible();
    expect(
      within(open).getByRole('button', { name: t('devices.test.wait', { seconds: 12 }) }),
    ).toBeDisabled();
  });

  it('is sent from the row’s menu too, opening the panel with the answer', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const post = testPush(() =>
      Promise.resolve({ outcome: 'delivered', at: new Date().toISOString() }),
    );
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await screen.findByRole('button', { name: 'Pixel 8' });
    await user.click(
      screen.getByRole('button', { name: t('devices.row.menu', { name: 'Pixel 8' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('devices.action.testPush') }));

    expect(post).toHaveBeenCalledWith('/devices/dev_1/test-push', {});
    expect(mounted.search()['device']).toBe('dev_1');
    expect(await within(await panel()).findByText(t('devices.test.deliveredCause'))).toBeVisible();
  });
});

describe('the test notification, from the row of the open device', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers in the panel already open, without a step of the back button', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const post = testPush(() =>
      Promise.resolve({ outcome: 'delivered', at: new Date().toISOString() }),
    );
    const user = userEvent.setup();
    const mounted = mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(
      await screen.findByRole('button', { name: t('devices.row.menu', { name: 'Pixel 8' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('devices.action.testPush') }));

    expect(post).toHaveBeenCalledTimes(1);
    expect(await within(open).findByText(t('devices.test.deliveredCause'))).toBeVisible();
    expect(mounted.router.history.length).toBe(1);
  });
});

describe('renaming — plan 17, B-21', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** `PATCH /devices/:id`, giving the device the label sent — and the backend then lists it. */
  function renames(changing: ReturnType<typeof changingDevices>): ReturnType<typeof vi.spyOn> {
    const base = anApprovedDevice();
    return vi.spyOn(api, 'patch').mockImplementation((_path: string, body: unknown) => {
      const label = (body as { label: string | null }).label;
      const changed = { ...base, label, displayName: label ?? base.reportedName };
      changing.set([changed]);
      return Promise.resolve(changed);
    });
  }

  it('saves on Enter, and the undo of the toast gives the old name back — S-100', async () => {
    const changing = changingDevices([anApprovedDevice()]);
    devicesBackend(changing.backend);
    const patch = renames(changing);
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.rename.start') }));
    const field = within(open).getByLabelText(t('devices.rename.label'));
    expect(field).toHaveFocus();
    expect(field).toHaveValue('Pixel 8');
    await user.clear(field);
    await user.type(field, '  Work phone  {Enter}');

    expect(patch).toHaveBeenCalledWith('/devices/dev_1', { label: 'Work phone' });
    expect(
      await within(open).findByRole('heading', { level: 2, name: 'Work phone' }),
    ).toBeVisible();
    await waitFor(() => {
      expect(within(open).getByRole('button', { name: t('devices.rename.start') })).toHaveFocus();
    });
    const row = screen.getByRole('table');
    expect(within(row).getByRole('button', { name: 'Work phone' })).toBeVisible();

    const toast = await screen.findByText(t('devices.rename.saved', { name: 'Work phone' }));
    const region =
      (toast.closest('[data-sonner-toast], li') as HTMLElement | null) ?? document.body;
    await user.click(within(region).getByRole('button', { name: t('devices.rename.undo') }));

    expect(patch).toHaveBeenLastCalledWith('/devices/dev_1', { label: null });
    expect(await within(open).findByRole('heading', { level: 2, name: 'Pixel 8' })).toBeVisible();
  });

  it('cancels on Escape and on Cancel, sending nothing — S-100', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const patch = vi.spyOn(api, 'patch');
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.rename.start') }));
    await user.type(within(open).getByLabelText(t('devices.rename.label')), 'x{Escape}');
    expect(within(open).queryByLabelText(t('devices.rename.label'))).toBeNull();
    expect(within(open).getByRole('heading', { level: 2, name: 'Pixel 8' })).toBeVisible();

    await user.click(within(open).getByRole('button', { name: t('devices.rename.start') }));
    await user.click(within(open).getByRole('button', { name: t('devices.rename.cancel') }));
    expect(within(open).queryByLabelText(t('devices.rename.label'))).toBeNull();
    expect(patch).not.toHaveBeenCalled();
  });

  it('goes back to the name the phone reports with "use the device’s name"', async () => {
    const labelled = anApprovedDevice({
      label: 'Work phone',
      displayName: 'Work phone',
      reportedName: 'SM-S918B',
    });
    const changing = changingDevices([labelled]);
    devicesBackend(changing.backend);
    const patch = vi.spyOn(api, 'patch').mockImplementation(() => {
      const back = { ...labelled, label: null, displayName: 'SM-S918B' };
      changing.set([back]);
      return Promise.resolve(back);
    });
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.rename.start') }));
    await user.click(
      within(open).getByRole('button', {
        name: t('devices.rename.useReported', { name: 'SM-S918B' }),
      }),
    );

    expect(patch).toHaveBeenCalledWith('/devices/dev_1', { label: null });
    expect(await within(open).findByRole('heading', { level: 2, name: 'SM-S918B' })).toBeVisible();
  });

  it.each([
    ['blank', '   ', 'devices.rename.empty'],
    ['too long', 'x'.repeat(61), 'devices.rename.tooLong'],
  ])('refuses a %s label before sending it — S-101', async (_case, typed, key) => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const patch = vi.spyOn(api, 'patch');
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.rename.start') }));
    const field = within(open).getByLabelText(t('devices.rename.label'));
    await user.clear(field);
    await user.type(field, `${typed}{Enter}`);

    expect(await within(open).findByRole('alert')).toHaveTextContent(t(key));
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(patch).not.toHaveBeenCalled();

    await user.type(field, 'a');
    expect(within(open).queryByRole('alert')).toBeNull();
  });

  it('accepts sixty characters, counted as the server counts them — S-101', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(anApprovedDevice());
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.rename.start') }));
    const field = within(open).getByLabelText(t('devices.rename.label'));
    await user.clear(field);
    await user.type(field, `${'y'.repeat(60)}{Enter}`);

    expect(patch).toHaveBeenCalledWith('/devices/dev_1', { label: 'y'.repeat(60) });
  });

  it.each([
    [
      'the rule the server named',
      new AppError('INVALID_INPUT', 'common.error.invalidInput', 't', {}, [
        { field: 'label', rule: 'controlCharacter' },
      ]),
      'devices.rename.controlCharacter',
    ],
    [
      'its own message, for a rule it did not name',
      new AppError('INVALID_INPUT', 'common.error.invalidInput', 't', {}, [
        { field: 'label', rule: 'somethingNew' },
      ]),
      'common.error.invalidInput',
    ],
    ['any other refusal', anError('FORBIDDEN', 'common.error.forbidden'), 'common.error.forbidden'],
  ])('says the server’s refusal by %s — S-101', async (_case, error, key) => {
    devicesBackend({ devices: [anApprovedDevice()] });
    vi.spyOn(api, 'patch').mockRejectedValue(error);
    const user = userEvent.setup();
    mountApp('/devices?device=dev_1');

    const open = await panel();
    await user.click(await within(open).findByRole('button', { name: t('devices.rename.start') }));
    await user.type(within(open).getByLabelText(t('devices.rename.label')), ' 2{Enter}');

    expect(await within(open).findByRole('alert')).toHaveTextContent(t(key));
    expect(within(open).getByLabelText(t('devices.rename.label'))).toBeVisible();
  });

  it('starts from the row’s menu, opening the panel with the field', async () => {
    devicesBackend({ devices: [anApprovedDevice()] });
    const user = userEvent.setup();
    const mounted = mountApp('/devices');

    await screen.findByRole('button', { name: 'Pixel 8' });
    await user.click(
      screen.getByRole('button', { name: t('devices.row.menu', { name: 'Pixel 8' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('devices.action.rename') }));

    expect(mounted.search()['device']).toBe('dev_1');
    const field = await within(await panel()).findByLabelText(t('devices.rename.label'));
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
  });
});
