import { type Page, expect, test } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { environment } from '../fixtures/environment';
import {
  openEveryAccordion,
  scrollsTheWholePage,
  tallerThanThePage,
} from '../fixtures/page-checks';
import { scenario } from '../scenarios';

/**
 * The page never scrolls (web/03 · A página nunca rola): every screen of the navigation and every
 * section of Settings, with every accordion open — the state where a screen is tallest —, on a
 * desktop and on a phone. A screen scrolls in a box of its own; when the page scrolls too, a second
 * scrollbar shows up, and the reason is almost always an element positioned outside the box that
 * scrolls. The failure names what reached past the bottom.
 */
const pages = scenario('page-never-scrolls');
const expected = pages.expect as {
  phoneViewport: { width: number; height: number };
  paths: string[];
};

async function visitEvery(page: Page): Promise<void> {
  for (const path of expected.paths) {
    await page.goto(`${environment.webUrl}${path}`);
    await page.locator('main').waitFor();
    await page.waitForLoadState('networkidle');
    await openEveryAccordion(page);
    expect(
      await scrollsTheWholePage(page),
      `${path}: ${(await tallerThanThePage(page)).join('\n')}`,
    ).toBe(false);
  }
}

test(`${pages.id} — on a desktop`, async ({ page }) => {
  test.setTimeout(180_000);
  await openSignedIn(page, pages.user, '/');
  await visitEvery(page);
});

test(`${pages.id} — on a phone`, async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(expected.phoneViewport);
  await openSignedIn(page, pages.user, '/');
  await visitEvery(page);
});
