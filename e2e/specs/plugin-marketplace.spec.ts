import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { settingsAddress } from '../fixtures/agent-settings';
import { openSignedIn, signIn } from '../fixtures/auth';
import type { AuthenticatedUser } from '../fixtures/auth';
import {
  externalRepository,
  MARKETPLACE,
  withoutMarketplacePlugins,
} from '../fixtures/marketplace';
import { scenario } from '../scenarios';

/**
 * A declared marketplace through the user's door — plan 29, F3 (B-11).
 *
 * The run's marketplace is two local repositories (`scripts/lib/e2e-marketplace.mjs`): its catalogue
 * lists one plugin in a folder of its own, one in the second repository fixed at its commit, and one
 * npm package. The screen says where each comes from (S-46); the one from the second repository
 * installs only after the dialog said the repository, the folder and the commit (S-47), and once —
 * installing it again leaves one (S-48); the npm package is listed, with why, and never installable
 * (S-49).
 */

const marketplace = scenario('plugin-marketplace');
const expected = marketplace.expect as {
  local: string;
  external: string;
  npm: string;
  originMarketplace: string;
  originGitPrefix: string;
  unsupportedNpm: string;
  externalWarning: string;
  externalPath: string;
  browse: string;
  install: string;
  installTitle: string;
};

let user: AuthenticatedUser;

test.beforeAll(async ({ browser }) => {
  user = await signIn(browser, marketplace.user);
});

test.beforeEach(async () => {
  await withoutMarketplacePlugins(user);
});

test.afterAll(async () => {
  await withoutMarketplacePlugins(user);
});

/** The plugins section, signed in, with the run's marketplace chosen in the browser. */
async function openCatalogue(page: Page): Promise<Locator> {
  await openSignedIn(page, marketplace.user, settingsAddress('plugins'));
  await page.getByRole('button', { name: expected.browse }).click();
  // Not `getByLabel`: the `<select>` sits inside its `<label>`, and Chromium folds the chosen
  // option into the name ("MarketplaceChoose one…") — the label's own leading text never changes.
  await page
    .locator('label', { hasText: /^Marketplace/ })
    .locator('select')
    .selectOption(MARKETPLACE);
  const catalogue = page.getByRole('list', { name: 'The plugins of this marketplace' });
  await expect(catalogue.getByRole('listitem')).toHaveCount(3);
  return catalogue;
}

/** The item of the catalogue of the plugin called [name]. */
function entry(catalogue: Locator, name: string): Locator {
  return catalogue.getByRole('listitem').filter({ hasText: name });
}

/** The rows of the installed plugins called [name]. */
function installedRows(page: Page, name: string): Locator {
  return page
    .getByRole('table', { name: 'The plugins of this installation' })
    .getByRole('row')
    .filter({ hasText: name });
}

/** Installs [name] from the catalogue, through its dialog. */
async function install(page: Page, catalogue: Locator, name: string): Promise<Locator> {
  await entry(catalogue, name).getByRole('button', { name: expected.install }).click();
  const dialog = page.getByRole('dialog', { name: `Install ${name}?` });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe(`${marketplace.id} — ${marketplace.title}`, () => {
  test('each entry says where it comes from — S-46', async ({ page }) => {
    const catalogue = await openCatalogue(page);
    const { url } = externalRepository();

    await expect(entry(catalogue, expected.local)).toContainText(expected.originMarketplace);
    // The second repository by its path, without the scheme: `file:///tmp/…` reads `/tmp/…`.
    await expect(entry(catalogue, expected.external)).toContainText(
      `${expected.originGitPrefix}${new URL(url).pathname}`,
    );
    await expect(entry(catalogue, expected.npm)).toContainText(expected.unsupportedNpm);
  });

  test('the plugin of another repository installs after the dialog said where from — S-47, S-48', async ({
    page,
  }) => {
    const catalogue = await openCatalogue(page);
    const { url, sha } = externalRepository();

    const dialog = await install(page, catalogue, expected.external);
    await expect(dialog).toContainText(expected.externalWarning);
    await expect(dialog).toContainText(url);
    await expect(dialog).toContainText(expected.externalPath);
    await expect(dialog).toContainText(sha.slice(0, 12));
    await dialog.getByRole('button', { name: expected.install }).click();
    await expect(dialog).toBeHidden();
    await expect(installedRows(page, expected.external)).toHaveCount(1);

    // S-48: the same install again answers the plugin already there — never a second one.
    const again = await install(page, catalogue, expected.external);
    await again.getByRole('button', { name: expected.install }).click();
    await expect(again).toBeHidden();
    await expect(installedRows(page, expected.external)).toHaveCount(1);
  });

  test('the npm package is listed, says why, and cannot be installed — S-49', async ({ page }) => {
    const catalogue = await openCatalogue(page);

    await expect(
      entry(catalogue, expected.npm).getByRole('button', { name: expected.install }),
    ).toBeDisabled();
    await expect(
      entry(catalogue, expected.local).getByRole('button', { name: expected.install }),
    ).toBeEnabled();
  });
});
