import { readFileSync } from 'node:fs';

import { type Page, expect, test } from '@playwright/test';

import { openSignedIn, signIn } from '../fixtures/auth';
import { environment } from '../fixtures/environment';
import { violationsOn } from '../fixtures/page-checks';
import { scenario } from '../scenarios';
import type { ScenarioUser } from '../scenarios';

/**
 * ADR-033 through the browser: the "Environment variables" section of Settings — a value stored and
 * in force, one waiting for the next start, one refused by its bounds, the section read-only for
 * whoever is not an operator, two tabs on the same variable, the `.env` the configuration makes, and
 * the axe in both themes.
 *
 * Serial: one installation, and every test restores what it stored.
 */
test.describe.configure({ mode: 'serial' });

interface Variable {
  readonly key: string;
  readonly name: string;
  readonly value: string;
  readonly refused?: string;
}

const settings = scenario('installation-settings');
const expected = settings.expect as {
  nonOperator: ScenarioUser;
  path: string;
  search: string;
  runtime: Variable;
  restart: Variable;
  commandLine: Variable;
  overridden: string;
  fromCommandLine: string;
  bounded: Variable;
  save: string;
  savedRuntime: string;
  savedRestart: string;
  restore: string;
  restoreLabel: string;
  restored: string;
  database: string;
  waits: string;
  pendingTitle: string;
  readOnlyTitle: string;
  changedElsewhere: string;
  generate: string;
  saveFile: string;
  tags: string[];
};

/** The row of one variable, found by its key through the search of the section. */
async function rowOf(page: Page, variable: Variable) {
  await page.getByPlaceholder(expected.search).fill(variable.key);
  const row = page.getByRole('listitem', { name: variable.name });
  await expect(row).toBeVisible();
  return row;
}

async function store(page: Page, variable: Variable): Promise<void> {
  const row = await rowOf(page, variable);
  await row.getByLabel(`Value of ${variable.name}`).fill(variable.value);
  await row.getByRole('button', { name: expected.save }).click();
}

async function restoreDefault(page: Page, variable: Variable): Promise<void> {
  const row = await rowOf(page, variable);
  await row.getByRole('button', { name: `${expected.restoreLabel} ${variable.name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: expected.restore }).click();
  await expect(row.getByText(expected.restored)).toBeVisible();
}

test(`${settings.id} — a runtime value stored is in force at once, from the database (S-102)`, async ({
  page,
}) => {
  await openSignedIn(page, settings.user, expected.path);
  await store(page, expected.runtime);

  const row = page.getByRole('listitem', { name: expected.runtime.name });
  await expect(row.getByText(expected.savedRuntime)).toBeVisible();
  await expect(row.getByText(expected.database, { exact: true })).toBeVisible();

  await restoreDefault(page, expected.runtime);
});

test(`${settings.id} — a restart value waits, and restoring it ends the wait (S-103)`, async ({
  page,
}) => {
  await openSignedIn(page, settings.user, expected.path);
  await store(page, expected.restart);

  const row = page.getByRole('listitem', { name: expected.restart.name });
  await expect(row.getByText(expected.savedRestart)).toBeVisible();
  await expect(row.getByText(expected.waits)).toBeVisible();
  await expect(page.getByText(expected.pendingTitle)).toBeVisible();

  await restoreDefault(page, expected.restart);
  await expect(page.getByText(expected.pendingTitle)).toHaveCount(0);
});

test(`${settings.id} — a value the command line sets stays in force, the stored one overridden (S-132, S-135)`, async ({
  page,
}) => {
  // The e2e run computes this variable and hands it to the backend with `--set`, as every script does.
  await openSignedIn(page, settings.user, expected.path);
  await store(page, expected.commandLine);

  const row = page.getByRole('listitem', { name: expected.commandLine.name });
  await expect(row.getByText(expected.overridden)).toBeVisible();
  await expect(row.getByText(expected.fromCommandLine, { exact: true })).toBeVisible();
  await expect(row.getByText(expected.waits)).toHaveCount(0);

  await restoreDefault(page, expected.commandLine);
});

test(`${settings.id} — a value out of bounds is refused, said in the field (S-104)`, async ({
  page,
}) => {
  await openSignedIn(page, settings.user, expected.path);
  await store(page, expected.bounded);

  const row = page.getByRole('listitem', { name: expected.bounded.name });
  await expect(row.getByText(String(expected.bounded.refused))).toBeVisible();
  await expect(row.getByText(expected.database, { exact: true })).toHaveCount(0);
});

test(`${settings.id} — whoever is not an operator reads the section, never changes it (S-105)`, async ({
  page,
}) => {
  await openSignedIn(page, expected.nonOperator, expected.path);

  await expect(page.getByText(expected.readOnlyTitle)).toBeVisible();
  const row = await rowOf(page, expected.runtime);
  await expect(row.getByRole('button', { name: expected.save })).toHaveCount(0);
});

test(`${settings.id} — a change made elsewhere first is said, and the typed value kept (S-106)`, async ({
  page,
  browser,
}) => {
  await openSignedIn(page, settings.user, expected.path);
  const row = await rowOf(page, expected.runtime);

  // The other tab: the same operator, storing first, on the revision this one read.
  const other = await signIn(browser, settings.user);
  const url = `${environment.backendUrl}/installation-settings/${expected.runtime.key}`;
  const headers = { authorization: `Bearer ${other.accessToken}`, 'if-match': '"0"' };
  const first = await fetch(url, {
    method: 'PUT',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ value: '3' }),
  });
  expect(first.status).toBe(200);

  await row.getByLabel(`Value of ${expected.runtime.name}`).fill(expected.runtime.value);
  await row.getByRole('button', { name: expected.save }).click();

  await expect(row.getByText(expected.changedElsewhere)).toBeVisible();
  await expect(row.getByLabel(`Value of ${expected.runtime.name}`)).toHaveValue(
    expected.runtime.value,
  );

  await restoreDefault(page, expected.runtime);
});

test(`${settings.id} — the .env saved has the value just stored (S-124)`, async ({ page }) => {
  await openSignedIn(page, settings.user, expected.path);
  await store(page, expected.runtime);
  await expect(page.getByText(expected.savedRuntime)).toBeVisible();

  await page.getByRole('button', { name: expected.generate }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: expected.saveFile }).click();
  const file = await download;

  expect(file.suggestedFilename()).toBe('remote-claude.env');
  const text = readFileSync(String(await file.path()), 'utf8');
  expect(text).toContain(`${expected.runtime.key}=${expected.runtime.value}\n`);
  expect(text).toContain('DATABASE_URL=\n');

  await page.keyboard.press('Escape');
  await restoreDefault(page, expected.runtime);
});

for (const theme of ['light', 'dark'] as const) {
  test(`${settings.id} — the section, a tip and the file pass the axe (S-107, ${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await openSignedIn(page, settings.user, expected.path);
    const row = await rowOf(page, expected.runtime);
    expect(await violationsOn(page, expected.tags), 'the section').toEqual([]);

    await row.getByRole('button', { name: `About ${expected.runtime.name}` }).focus();
    await expect(page.getByRole('tooltip')).toBeVisible();
    expect(await violationsOn(page, expected.tags), 'the tip').toEqual([]);

    await page.getByRole('button', { name: expected.generate }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await violationsOn(page, expected.tags), 'the file').toEqual([]);
  });
}
