import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { callApi } from '../fixtures/api';
import { openSignedIn, signInAgain } from '../fixtures/auth';
import { approvePhone, connectedPhone, registerPhone } from '../fixtures/devices';
import type { Phone } from '../fixtures/devices';
import {
  answeredFromThePhone,
  devicesAddress,
  rowOf,
  rows,
  statusOf,
  trailOf,
  uniqueName,
} from '../fixtures/devices-screen';
import { environment, limitsStack } from '../fixtures/environment';
import { workspaceFor } from '../fixtures/live-session';
import { scrollsSideways, violationsOn } from '../fixtures/page-checks';
import { withDatabase } from '../fixtures/retention';
import { E2eSocket } from '../fixtures/ws';
import { scenario } from '../scenarios';

/**
 * The devices screen through the user's door — plan 17, F4 (B-24, B-25, B-28): a phone approved by
 * the code it shows, the screen reproduced by its address, the approval that asks for a fresh
 * sign-in, the batch revocation that closes the sockets at once, the phone, the keyboard and axe —
 * and the guarantees of plan 02 proved again through the new door: a phone never approves another
 * (02 · D-02), a revoked one never answers again, and a pending one forgotten for 8 days is gone
 * (02 · D-11).
 *
 * The phones are the **contract**, not the app — registered over HTTP and connected with the
 * installation in the handshake, as `mobile-approval.spec.ts` does. The app proves its half in
 * `pnpm test:e2e:mobile` (B-27, B-32).
 */

const devices = scenario('devices-screen');
const expected = devices.expect as {
  fixture: string;
  closeCode: number;
  revokedReason: string;
  forbiddenCode: string;
  notFoundCode: string;
  stepUpWindowMs: number;
  expiredDaysAgo: number;
  phoneViewport: { width: number; height: number };
  themes: ('light' | 'dark')[];
  tags: string[];
};

const context = workspaceFor(devices.user);

/** A phone named `name`, registered and approved from the browser's side of the API. */
async function approvedNamed(name: string): Promise<Phone> {
  const phone = await registerPhone(context().user, { name });
  await approvePhone(context().user, phone);
  return phone;
}

/** Opens the screen signed in, with `search` in its address — on the limits web when asked. */
async function openDevices(
  page: Page,
  search: Readonly<Record<string, string | boolean>>,
  webUrl?: string,
): Promise<void> {
  await openSignedIn(page, devices.user, devicesAddress(search), webUrl);
  await expect(page.getByRole('heading', { name: 'Devices', level: 1 })).toBeVisible();
}

/**
 * How the handshake of a revoked installation ends: closed at once, before `connection.ready` — the
 * one door a phone answers through is shut to it.
 */
async function refusedAtTheHandshake(phone: Phone): Promise<{ code: number; reason: string }> {
  const again = await E2eSocket.open();
  await expect(again.authenticate(context().user.accessToken, phone.installId)).rejects.toThrow();
  return again.waitForClose();
}

/**
 * The cells of the devices table whose content is wider than the cell — a header word running into
 * the next column, a chip sticking out of its own: what a squeezed `table-fixed` looks like. A
 * truncated name does not count: it is clipped, with its ellipsis, on purpose.
 */
function squeezedCells(page: Page): Promise<string[]> {
  return page.locator('table[data-device-list]').evaluate((table) =>
    [...table.querySelectorAll('th, td')]
      .filter((cell) => cell.getClientRects().length > 0)
      .flatMap((cell) => {
        const edge = cell.getBoundingClientRect().right + 1;
        const over = [...cell.querySelectorAll('*')].some(
          (inner) =>
            inner.getClientRects().length > 0 &&
            !inner.classList.contains('truncate') &&
            inner.closest('.truncate') === null &&
            inner.getBoundingClientRect().right > edge,
        );
        return cell.scrollWidth > cell.clientWidth + 1 || over
          ? [(cell.textContent ?? '').trim().slice(0, 40)]
          : [];
      }),
  );
}

/** The `code` of an error envelope. */
async function errorCodeOf(response: Response): Promise<string | undefined> {
  return ((await response.json()) as { error?: { code?: string } }).error?.code;
}

test.describe('approving by the code — plan 17, B-24', () => {
  test(`17·S-111 — the pending one on top, the code the phone got, approved by the second step, and it decides`, async ({
    page,
  }) => {
    const tag = uniqueName('approve');
    await approvedNamed(`${tag} spare`);
    const fresh = await registerPhone(context().user, {
      name: `${tag} new`,
      model: 'Pixel 8',
      osVersion: 'Android 15',
    });

    await openDevices(page, { q: tag });

    // The one waiting is pinned on top of the list, whatever its last access.
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText(`${tag} new`);
    await expect(rows(page).first()).toContainText('Waiting for approval');

    await rowOf(page, `${tag} new`).getByRole('button', { name: 'Approve this device' }).click();
    const dialog = page.getByRole('dialog', { name: `Approve ${tag} new?` });
    await expect(dialog).toBeVisible();
    // The very code the register handed the phone — what its pending screen shows.
    await expect(dialog.getByText(fresh.verificationCode, { exact: true })).toBeVisible();
    await expect(dialog).toContainText('Pixel 8 · Android 15');
    // Opening the second step approves nothing.
    expect(await statusOf(context().user, fresh.deviceId)).toBe('pending');

    await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(rowOf(page, `${tag} new`)).toContainText('Approved');
    expect(await statusOf(context().user, fresh.deviceId)).toBe('approved');

    // Approved, it now answers a permission request — the browser sees the answer come from it.
    await answeredFromThePhone(context(), fresh, expected.fixture);
  });

  test('17·S-115 — rename, filter, search and sort: the address reproduces the screen after a reload', async ({
    page,
  }) => {
    const tag = uniqueName('reload');
    const phone = await approvedNamed(`${tag} phone`);
    await registerPhone(context().user, { name: `${tag} other` });

    await openDevices(page, {});
    await page.getByLabel('Search by name or model').fill(tag);
    await page
      .getByRole('group', { name: 'Show' })
      .getByRole('button', { name: 'Approved' })
      .click();
    await page.getByLabel('Sort by').selectOption('name');
    await expect(rows(page)).toHaveCount(1);

    await rowOf(page, `${tag} phone`)
      .getByRole('button', { name: `${tag} phone`, exact: true })
      .click();
    const panel = page.getByRole('complementary', { name: 'Device details' });
    await panel.getByRole('button', { name: 'Rename this device' }).click();
    await panel.getByRole('textbox', { name: 'Name of this device' }).fill(`${tag} renamed`);
    await panel.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(panel.getByRole('heading', { name: `${tag} renamed` })).toBeVisible();

    // The search settles into the address as a person stops typing; the rest is there at once.
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(tag);
    const address = new URL(page.url());
    expect(Object.fromEntries(address.searchParams)).toMatchObject({
      status: 'approved',
      sort: 'name',
      device: phone.deviceId,
    });

    await page.reload();

    await expect(page.getByLabel('Search by name or model')).toHaveValue(tag);
    await expect(
      page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Approved' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Sort by')).toHaveValue('name');
    await expect(rows(page)).toHaveCount(1);
    await expect(
      page
        .getByRole('complementary', { name: 'Device details' })
        .getByRole('heading', { name: `${tag} renamed` }),
    ).toBeVisible();
    expect(new URL(page.url()).search).toBe(address.search);
  });

  test(`17·S-141 — past the step-up window, approving asks for the sign-in, comes back to the dialog, and only the next click approves`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const name = uniqueName('stepup');
    const phone = await registerPhone(context().user, { name });

    // The limits stack has the approval window at its floor (`LIMITS_STACK`, D-12); the main one has
    // it at the ceiling, for the specs that approve a phone minutes after signing in.
    await openDevices(page, { q: name }, limitsStack().webUrl);
    await expect(rowOf(page, name)).toBeVisible();

    // Past the window: the sign-in that opened the page no longer counts as recent.
    await page.waitForTimeout(expected.stepUpWindowMs + 2_000);
    await rowOf(page, name).getByRole('button', { name: 'Approve this device' }).click();
    const dialog = page.getByRole('dialog', { name: `Approve ${name}?` });
    await dialog.getByRole('button', { name: 'Approve', exact: true }).click();

    await expect(dialog.getByRole('alert')).toContainText('Sign in again to approve');
    expect(await statusOf(context().user, phone.deviceId)).toBe('pending');

    await signInAgain(page, dialog, devices.user);
    await page.waitForURL(
      (url) => url.pathname === '/devices' && url.searchParams.get('approve') === 'true',
    );

    // Back with a fresh sign-in, on the same question — and nothing approved on its own.
    const reopened = page.getByRole('dialog', { name: `Approve ${name}?` });
    await expect(reopened).toBeVisible();
    await expect(reopened.getByText(phone.verificationCode, { exact: true })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('approve')).toBe('true');
    expect(await statusOf(context().user, phone.deviceId)).toBe('pending');

    await reopened.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(reopened).toBeHidden();
    expect(await statusOf(context().user, phone.deviceId)).toBe('approved');
  });
});

test.describe('revoking closes the door — plan 17, B-25', () => {
  test(`17·S-112 — two phones with open sockets, revoked in one batch: both closed with 4401, neither answers again, one trail line each`, async ({
    page,
  }) => {
    const tag = uniqueName('batch');
    const phones = [await approvedNamed(`${tag} one`), await approvedNamed(`${tag} two`)];
    const sockets = await Promise.all(phones.map((phone) => connectedPhone(context().user, phone)));
    const closed = sockets.map((socket) => socket.waitForClose(30_000));

    await openDevices(page, { q: tag });
    await page.getByRole('checkbox', { name: `Select ${tag} one` }).check();
    await page.getByRole('checkbox', { name: `Select ${tag} two` }).check();
    await page.getByRole('button', { name: 'Revoke selected' }).click();

    const dialog = page.getByRole('dialog', { name: 'Revoke 2 devices?' });
    await expect(dialog.getByRole('list', { name: 'Devices this affects' })).toContainText(
      `${tag} one`,
    );
    await expect(dialog.getByRole('list', { name: 'Devices this affects' })).toContainText(
      `${tag} two`,
    );
    await dialog.getByRole('button', { name: 'Revoke', exact: true }).click();

    // At once, on the sockets that were already open — not when their tokens run out.
    for (const closure of await Promise.all(closed)) {
      expect(closure.code).toBe(expected.closeCode);
    }
    await expect(page.getByText('Revoked: 2')).toBeVisible();

    for (const phone of phones) {
      expect(await statusOf(context().user, phone.deviceId)).toBe('revoked');
      // Neither comes back: the handshake of the installation is refused as revoked.
      expect(await refusedAtTheHandshake(phone)).toEqual({
        code: expected.closeCode,
        reason: expected.revokedReason,
      });
      // One line of the trail per device, not one for the batch.
      expect(await trailOf(context().user, 'device.revoked', phone.deviceId)).toHaveLength(1);
    }
  });

  test('17·S-112 — refusing a pending phone through its panel', async ({ page }) => {
    const name = uniqueName('refuse');
    const phone = await registerPhone(context().user, { name });

    await openDevices(page, { q: name, device: phone.deviceId });
    const panel = page.getByRole('complementary', { name: 'Device details' });
    await panel.getByRole('button', { name: 'Refuse', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: `Refuse ${name}?` });
    await expect(dialog).toContainText('waiting for approval, will be refused');
    await dialog.getByRole('button', { name: 'Refuse', exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(
      panel.getByText('Nothing — its connections were closed, and new ones are refused.'),
    ).toBeVisible();
    expect(await statusOf(context().user, phone.deviceId)).toBe('revoked');
    expect((await refusedAtTheHandshake(phone)).code).toBe(expected.closeCode);
    expect(await trailOf(context().user, 'device.revoked', phone.deviceId)).toHaveLength(1);
  });

  test('17·S-113 — a phone asking to approve another is still refused (02 · D-02)', async () => {
    const tag = uniqueName('d02');
    const approver = await approvedNamed(`${tag} approved`);
    const waiting = await registerPhone(context().user, { name: `${tag} waiting` });

    const response = await callApi(context().user, `/devices/${waiting.deviceId}/approval`, {
      method: 'POST',
      installId: approver.installId,
    });

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe(expected.forbiddenCode);
    expect(await statusOf(context().user, waiting.deviceId)).toBe('pending');
  });
});

test.describe('the phone, the keyboard, axe and the pending one that expired — plan 17, B-28', () => {
  test('17·S-115 — on a phone: cards, the drawer, and nothing scrolls sideways', async ({
    page,
  }) => {
    const name = uniqueName('cards');
    await approvedNamed(name);
    await page.setViewportSize(expected.phoneViewport);

    await openDevices(page, { q: name });
    await expect(page.locator('ul[data-device-list]')).toBeVisible();
    await expect(page.locator('table[data-device-list]')).toHaveCount(0);
    await expect(rowOf(page, name)).toContainText('Approved');
    expect(await scrollsSideways(page)).toBe(false);

    await rowOf(page, name).getByRole('button', { name, exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Device details' });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('heading', { name })).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
  });

  test('17·S-115 — on a desktop with the panel and the help open: the table drops columns, never squeezes them', async ({
    page,
  }) => {
    const tag = uniqueName('narrow');
    await approvedNamed(`${tag} approved`);
    await registerPhone(context().user, { name: `${tag} pending` });
    await page.setViewportSize({ width: 1280, height: 800 });

    await openDevices(page, { q: tag });
    const table = page.locator('table[data-device-list]');
    const header = (name: string) => table.getByRole('columnheader', { name, exact: true });
    const approveInRow = rowOf(page, `${tag} pending`).getByRole('button', {
      name: 'Approve this device',
    });

    // The list alone: every column, and the row's own "Approve" — the short word, named in full.
    await expect(header('App')).toBeVisible();
    await expect(header('Language')).toBeVisible();
    await expect(approveInRow).toHaveText('Approve');
    expect(await squeezedCells(page)).toEqual([]);

    // The panel and the help beside it: what the panel repeats leaves the table, nothing overlaps.
    await rowOf(page, `${tag} pending`)
      .getByRole('button', { name: `${tag} pending`, exact: true })
      .click();
    await expect(page.getByRole('complementary', { name: 'Device details' })).toBeVisible();
    await page.getByRole('button', { name: 'Help for this screen' }).click();
    await expect(header('App')).toBeHidden();
    await expect(header('Language')).toBeHidden();
    await expect(header('Approved')).toBeHidden();
    await expect(header('Device')).toBeVisible();
    await expect(header('State')).toBeVisible();
    await expect(approveInRow).toBeHidden();
    expect(await squeezedCells(page)).toEqual([]);
    expect(await scrollsSideways(page)).toBe(false);

    // Approving still has its door: the panel's own button.
    await expect(
      page
        .getByRole('complementary', { name: 'Device details' })
        .getByRole('button', { name: 'Approve this device' }),
    ).toBeVisible();
  });

  test('17·S-115 — revoking with the keyboard alone', async ({ page }) => {
    const name = uniqueName('keys');
    const phone = await approvedNamed(name);

    await openDevices(page, {});
    // `/` puts the focus in the search; from there, nothing but keys.
    await page.keyboard.press('/');
    await expect(page.getByLabel('Search by name or model')).toBeFocused();
    await page.keyboard.type(name);
    await expect(rows(page)).toHaveCount(1);

    const menu = page.getByRole('button', { name: `Actions for ${name}` });
    await expect(async () => {
      await page.keyboard.press('Tab');
      await expect(menu).toBeFocused({ timeout: 200 });
    }).toPass({ timeout: 15_000 });
    await page.keyboard.press('Enter');

    const revoke = page.getByRole('menuitem', { name: 'Revoke', exact: true });
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(async () => {
      await page.keyboard.press('ArrowDown');
      await expect(revoke).toBeFocused({ timeout: 200 });
    }).toPass({ timeout: 10_000 });
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: `Revoke ${name}?` });
    // The way out has the focus; the destructive answer is one deliberate key away.
    await expect(dialog.getByRole('button', { name: 'Keep' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Revoke', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(dialog).toBeHidden();
    await expect(page.getByText('Revoked: 1')).toBeVisible();
    expect(await statusOf(context().user, phone.deviceId)).toBe('revoked');
  });

  for (const theme of expected.themes) {
    test(`17·S-115 — axe finds nothing on the screen, its panel and its two dialogs (${theme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const name = uniqueName('axe');
      const phone = await registerPhone(context().user, { name, model: 'Pixel 8' });

      await openDevices(page, { q: name, device: phone.deviceId });
      const panel = page.getByRole('complementary', { name: 'Device details' });
      await expect(panel.getByText('Verification code')).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the screen with its panel').toEqual([]);

      await panel.getByRole('button', { name: 'Approve this device' }).click();
      const approve = page.getByRole('dialog', { name: `Approve ${name}?` });
      await expect(approve.getByText(phone.verificationCode, { exact: true })).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the approval').toEqual([]);
      await approve.getByRole('button', { name: 'Cancel' }).click();
      await expect(approve).toBeHidden();

      await panel.getByRole('button', { name: 'Refuse', exact: true }).click();
      const refuse = page.getByRole('dialog', { name: `Refuse ${name}?` });
      await expect(refuse.getByRole('button', { name: 'Keep' })).toBeFocused();
      expect(await violationsOn(page, expected.tags), 'the refusal').toEqual([]);
      await refuse.getByRole('button', { name: 'Keep' }).click();
    });
  }

  test(`17·S-117 — a pending phone registered ${String(expected.expiredDaysAgo)} days ago is not listed and cannot be approved (02 · D-11)`, async ({
    page,
  }) => {
    const name = uniqueName('expired');
    const phone = await registerPhone(context().user, { name });
    // The scenario's clock: no door of the product writes a registration days old, so it is aged
    // where it is kept. The screen and the approval are the subject.
    await withDatabase(environment.databaseUrl, (pool) =>
      pool.query(
        `UPDATE "devices"
            SET "registered_at" = now() - make_interval(days => $2),
                "last_seen_at" = now() - make_interval(days => $2)
          WHERE "id" = $1`,
        [phone.deviceId, expected.expiredDaysAgo],
      ),
    );

    await openDevices(page, { status: 'all', q: name });
    await expect(page.getByText('No device with these filters')).toBeVisible();
    await expect(rows(page)).toHaveCount(0);

    // A link straight to its approval opens nothing to approve.
    await page.goto(
      devicesAddress({ status: 'all', q: name, device: phone.deviceId, approve: true }),
    );
    await expect(page.getByText('Device not found')).toBeVisible();
    await expect(page.getByRole('dialog', { name: `Approve ${name}?` })).toHaveCount(0);

    const response = await callApi(context().user, `/devices/${phone.deviceId}/approval`, {
      method: 'POST',
    });
    expect(response.status).toBe(404);
    expect(await errorCodeOf(response)).toBe(expected.notFoundCode);
  });
});
