import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { openSignedIn } from '../../fixtures/auth';
import { logLines, logsAddress, openChain, tracedCall } from '../../fixtures/diagnostics';
import { environment } from '../../fixtures/environment';
import { workspaceFor } from '../../fixtures/live-session';
import { helpByItsIcon, scrollsSideways, violationsOn } from '../../fixtures/page-checks';
import type { ScreenChecks } from '../../fixtures/page-checks';
import { scenario } from '../../scenarios';

/**
 * The two screens as a person meets them — plan 18, F5, B-35 (S-123): on a phone, with nothing that
 * scrolls sideways; axe with nothing to say, in both themes, with what opens over them; the help
 * opened by its icon and by the palette; and a link of the logs with its filters reproducing the same
 * list after a reload.
 */

const diagnostics = scenario('diagnostics');
const expected = diagnostics.expect as unknown as ScreenChecks;

const context = workspaceFor(diagnostics.user);

/** The two screens, by address and by the title of their help — a panel beside the screen. */
const SCREENS = [
  { address: '/diagnostics/health', title: 'Health' },
  { address: '/diagnostics/logs', title: 'Logs' },
] as const;

/** A trace with two calls of the API in it — what a link of the logs filters by. */
async function aTraceOfTwoCalls(): Promise<string> {
  const traceId = randomUUID();
  await tracedCall(context().user, '/workspaces', traceId);
  await tracedCall(context().user, '/engines', traceId);
  return traceId;
}

/** The text of every line the list draws, in order. */
function linesShown(page: Page): Promise<string[]> {
  return logLines(page).allInnerTexts();
}

test.describe('the screens on a phone, axe, the help and the link — plan 18, B-35', () => {
  test('18·S-123 — on a phone: both screens fit, the logs keep their filters in a sheet', async ({
    page,
  }) => {
    await page.setViewportSize(expected.phoneViewport);

    await openSignedIn(page, diagnostics.user, '/diagnostics/health');
    await expect(page.getByRole('heading', { name: 'Health', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send ping' })).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);

    await page.goto(`${environment.webUrl}/diagnostics/logs`);
    await expect(logLines(page).first()).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);

    // Under `md` the filters are a sheet, opened on its search.
    await page.getByRole('button', { name: 'Filters' }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('searchbox', { name: 'Search' })).toBeFocused();
    expect(await scrollsSideways(page)).toBe(false);
  });

  test('18·S-123 — the help of each screen opens by its icon and by the palette', async ({
    page,
  }) => {
    await openSignedIn(page, diagnostics.user, SCREENS[0].address);

    for (const screen of SCREENS) {
      await page.goto(`${environment.webUrl}${screen.address}`);
      await expect(page.getByRole('heading', { name: screen.title, level: 1 })).toBeVisible();
      const drawer = page.getByRole('complementary', { name: `Help: ${screen.title}` });

      // By its icon.
      await helpByItsIcon(page, drawer);
      expect(await violationsOn(page, expected.tags), `the help of ${screen.title}`).toEqual([]);
      await drawer.getByRole('button', { name: 'Close the help' }).click();
      await expect(drawer).toBeHidden();

      // By the palette.
      await page.keyboard.press('Control+Shift+P');
      const palette = page.getByRole('dialog', { name: 'Command palette' });
      await palette.getByRole('combobox').fill('>Help for this screen');
      await palette.getByRole('option', { name: 'Help for this screen' }).click();
      await expect(drawer).toBeVisible();
      await drawer.getByRole('button', { name: 'Close the help' }).click();
      await expect(drawer).toBeHidden();
    }
  });

  for (const theme of expected.themes) {
    test(`18·S-123 — axe finds nothing on either screen, nor on what opens over them (${theme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const traceId = await aTraceOfTwoCalls();

      await openSignedIn(page, diagnostics.user, '/diagnostics/health');
      await expect(page.locator('li[data-status]').first()).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the health').toEqual([]);

      await page.goto(`${environment.webUrl}${logsAddress({ traceId })}`);
      await expect(logLines(page).first()).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the logs').toEqual([]);

      await logLines(page).first().click();
      await expect(page.getByRole('button', { name: 'Close the line' })).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'a line opened').toEqual([]);

      await openChain(page, `Open the chain of trace ${traceId}`);
      expect(await violationsOn(page, expected.tags), 'the chain of a trace').toEqual([]);
    });
  }

  test('18·S-123 — a link of the logs with its filters reproduces the same list after a reload', async ({
    page,
  }) => {
    const traceId = await aTraceOfTwoCalls();
    const address = logsAddress({ traceId, op: 'http.request', level: 'debug' });

    await openSignedIn(page, diagnostics.user, address);
    await expect(logLines(page)).toHaveCount(2);
    const before = await linesShown(page);
    expect(before.join('\n')).toContain('http request');

    await page.reload();
    await expect(logLines(page)).toHaveCount(2);
    expect(await linesShown(page)).toEqual(before);
    expect(new URL(page.url()).searchParams.get('traceId')).toBe(traceId);
  });
});
