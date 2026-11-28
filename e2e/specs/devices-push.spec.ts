import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { approvePhone, providerMessages, registerPhone } from '../fixtures/devices';
import type { Phone } from '../fixtures/devices';
import {
  answeredFromThePhone,
  devicesAddress,
  trailOf,
  uniqueName,
} from '../fixtures/devices-screen';
import { workspaceFor } from '../fixtures/live-session';
import { scenario } from '../scenarios';

/**
 * The test notification and the history of a phone, through the user's door — plan 17, F4 (B-26).
 *
 * The provider is the double the hermetic web run serves beside the scripted backend
 * (`pushProviderDouble` in `scripts/lib/stack.mjs`): the backend's own push code — the credential,
 * the signed exchange, the body — talks to it as to the real one, and the suite reads back what
 * crossed. So "reaches the provider" and "carries nothing of a session" are read on the wire, not
 * assumed from a unit test.
 */

const devices = scenario('devices-screen');
const expected = devices.expect as {
  fixture: string;
  testPushAppVersion: string;
  pushDataKeys: string[];
  neverInAPush: string[];
};

const context = workspaceFor(devices.user);

/** A phone named `name` with a push token and the permission to notify, approved. */
async function notifiablePhone(name: string): Promise<Phone & { pushToken: string }> {
  const pushToken = `e2e-push-${randomUUID()}`;
  const phone = await registerPhone(context().user, {
    name,
    appVersion: expected.testPushAppVersion,
    pushToken,
    notificationPermission: 'granted',
  });
  await approvePhone(context().user, phone);
  return { ...phone, pushToken };
}

test(`17·S-114 — the test notification reaches the provider with no content, and shows in the history and the trail`, async ({
  page,
}) => {
  const name = uniqueName('test-push');
  const phone = await notifiablePhone(name);

  await openSignedIn(page, devices.user, devicesAddress({ q: name, device: phone.deviceId }));
  const panel = page.getByRole('complementary', { name: 'Device details' });
  await expect(panel.getByText('Ready', { exact: true }).first()).toBeVisible();

  await panel.getByRole('button', { name: 'Send a test notification' }).click();
  await expect(
    panel.getByText('The notification service took the test notification.'),
  ).toBeVisible();

  // On the wire: one test message for this phone's token, authorised, saying which device and
  // nothing else — no session, no request, no command, no file.
  const tests = (await providerMessages()).filter(
    (received) =>
      received.body.message['token'] === phone.pushToken &&
      (received.body.message['data'] as { kind?: string } | undefined)?.kind === 'test',
  );
  expect(tests).toHaveLength(1);
  const [sent] = tests;
  expect(sent?.authorised).toBe(true);
  const data = sent?.body.message['data'] as Record<string, unknown>;
  expect(Object.keys(data).sort()).toEqual(expected.pushDataKeys);
  expect(data['deviceId']).toBe(phone.deviceId);
  const wire = JSON.stringify(sent?.body);
  for (const word of expected.neverInAPush) {
    expect(wire, `a test notification carries no ${word}`).not.toContain(word);
  }

  // The history of the device and the trail both have it.
  await page.reload();
  const reloaded = page.getByRole('complementary', { name: 'Device details' });
  await expect(reloaded.getByText('Test notification sent')).toBeVisible();
  await expect(reloaded.getByText(/^Last delivery .*: delivered$/)).toBeVisible();
  const trail = await trailOf(context().user, 'device.pushTested', phone.deviceId);
  expect(trail).toHaveLength(1);
  expect(trail[0]?.details).toMatchObject({ outcome: 'delivered' });
});

test(`17·S-118 — an answer given from a phone shows among that phone's answers, with the way to the trail`, async ({
  page,
}) => {
  const tag = uniqueName('answers');
  const answering = await registerPhone(context().user, { name: `${tag} answering` });
  await approvePhone(context().user, answering);
  const idle = await registerPhone(context().user, { name: `${tag} idle` });
  await approvePhone(context().user, idle);

  const sessionId = await answeredFromThePhone(context(), answering, expected.fixture);

  await openSignedIn(page, devices.user, devicesAddress({ q: tag, device: answering.deviceId }));
  const panel = page.getByRole('complementary', { name: 'Device details' });
  await expect(panel.getByText(/^Allowed · /)).toHaveCount(1);
  const toTheTrail = panel.getByRole('link', { name: 'Open the session in the audit trail' });
  await expect(toTheTrail).toHaveCount(1);

  await toTheTrail.click();
  await page.waitForURL((url) => url.pathname === '/audit');
  expect(new URL(page.url()).searchParams.get('sessionId')).toBe(sessionId);
  await expect(page.getByRole('heading', { name: 'What ran on your machine' })).toBeVisible();

  // The other phone of the same person answered nothing, and its history says so.
  await page.goto(devicesAddress({ q: tag, device: idle.deviceId }));
  await expect(
    page
      .getByRole('complementary', { name: 'Device details' })
      .getByText('No answer was given from this device yet.'),
  ).toBeVisible();
});
