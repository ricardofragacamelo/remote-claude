import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import {
  connectedStatus,
  openedSessionOf,
  recordedTurn,
  send,
  turnSummaries,
  turnsEnded,
} from '../fixtures/claude-panel';
import { environment } from '../fixtures/environment';
import { folderWith, literally } from '../fixtures/explorer';
import { sessionsOpened, workbenchSuite } from '../fixtures/folder-tree';
import { openUsageSignedIn, usageAddress, withoutBudgets } from '../fixtures/usage';
import { sendFirstPrompt, workbenchAddress } from '../fixtures/workbench';
import { scenario } from '../scenarios';

/**
 * A blocking budget through the user's door — plan 16, F4 (B-31): made on the screen, crossed by a
 * turn that still finishes, said by a notification kept in the centre and by the status bar; the
 * prompt after it refused in the composer, translated, with the way to the budgets; a higher limit
 * letting the next one through — and both changes on `/audit` (S-123).
 *
 * The budget is a folder's, the folder this test's own: a blocking budget of the whole account would
 * refuse the prompts of every spec that runs after it.
 */

const budgets = scenario('budgets');
const expected = budgets.expect as {
  first: string;
  second: string;
  released: string;
  limit: string;
  raisedLimit: string;
  thresholds: string;
  spent: string;
  limitShown: string;
  raisedShown: string;
  percentCrossed: number;
  percentRaised: number;
  alert: string;
  refusal: string;
  refusalLink: string;
  exceeded: string;
};

const suite = workbenchSuite(budgets.user);
const opened = sessionsOpened(suite.user);
withoutBudgets(suite.user);

/** What the budgets of `folder` are called on screen. */
function dailyBudgetOf(folder: string): string {
  return `Daily budget for ${folder}`;
}

/** The item of the budgets tab of the budget called `name`. */
function budgetItem(page: Page, name: string): Locator {
  return page.getByRole('list', { name: 'Your budgets' }).getByRole('listitem', { name });
}

/**
 * Creates, from the budgets tab on screen, a daily budget of `folder` that refuses new prompts at its
 * limit — every field filled as a person fills it.
 */
async function createBlockingBudget(page: Page, folder: string): Promise<void> {
  await page.getByRole('button', { name: 'New budget' }).click();
  const editor = page.getByRole('dialog', { name: 'New budget' });
  await expect(editor).toBeVisible();

  // By the role: the text of a label that wraps its select holds the select's options too.
  await editor.getByRole('combobox', { name: 'Counts' }).selectOption({ label: 'One folder' });
  await editor.getByRole('combobox', { name: 'Period' }).selectOption({ label: 'Day' });
  await editor.getByRole('combobox', { name: 'Folder', exact: true }).selectOption(folder);
  await editor.getByLabel('Limit, in dollars').fill(expected.limit);
  await editor.getByLabel('Warn at (%)').fill(expected.thresholds);
  await editor.getByLabel('Warn and refuse new prompts').check();
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor).toBeHidden();

  const item = budgetItem(page, dailyBudgetOf(folder));
  await expect(item).toBeVisible();
  await expect(item).toContainText('Refuses new prompts at 100 %');
}

/** Raises the limit of the budget of `folder` from its row's menu, on the budgets tab on screen. */
async function raiseBudget(page: Page, folder: string): Promise<void> {
  const name = dailyBudgetOf(folder);
  await budgetItem(page, name)
    .getByRole('button', { name: `Actions of ${name}` })
    .click();
  await page.getByRole('menuitem', { name: 'Edit budget' }).click();
  const editor = page.getByRole('dialog', { name: `Edit ${name}` });
  await expect(editor).toBeVisible();

  await editor.getByLabel('Limit, in dollars').fill(expected.raisedLimit);
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor).toBeHidden();
}

test('16·S-118 — a blocking budget: crossed by a turn that finishes, said everywhere, the next prompt refused until the limit is raised', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const folder = folderWith(suite.tree().gamma, {});
  const name = dailyBudgetOf(folder);
  await suite.openTab(folder);

  // Made on the screen, before the first turn.
  await openUsageSignedIn(page, budgets.user, usageAddress({ tab: 'budgets' }));
  await createBlockingBudget(page, folder);

  // Two turns in the folder: the second crosses the limit — and still finishes.
  await page.goto(`${environment.webUrl}${workbenchAddress(folder)}`);
  await expect(connectedStatus(page)).toBeVisible();
  await sendFirstPrompt(page, `say hello [fixture:${expected.first}]`);
  opened(await openedSessionOf(page));
  await expect(turnsEnded(page, 1)).toBeVisible();
  await recordedTurn(page, expected.second);

  // The alert: a notification — a toast, asked again on the turn's end or on the next minute —, kept
  // in the centre, and the status bar on the budget closest to its limit.
  await expect(page.getByText(expected.alert).first()).toBeVisible({ timeout: 75_000 });
  await expect(
    page.getByRole('button', {
      name: new RegExp(
        `${literally(name)} at ${String(expected.percentCrossed)} %, ${expected.exceeded}\\. Open the budgets\\.$`,
      ),
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Notifications: \d+ unread$/ }).click();
  const centre = page.getByRole('dialog', { name: 'Notifications' });
  await expect(
    centre.getByRole('list', { name: 'Notifications, newest first' }).getByText(expected.alert),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(centre).toBeHidden();

  // The next prompt is refused, in the composer, with which budget, how much and the way back.
  await send(page, `one more [fixture:${expected.released}]`);
  const refusal = page.getByRole('alert').filter({ hasText: expected.refusal });
  await expect(refusal).toBeVisible();
  await expect(refusal).toContainText(`${name} ${expected.refusal}`);
  await expect(turnSummaries(page)).toHaveCount(2);

  // The way back: the budgets, where the limit is raised.
  await refusal.getByRole('link', { name: expected.refusalLink }).click();
  const item = budgetItem(page, name);
  await expect(item).toContainText(
    `${String(expected.percentCrossed)} % — ${expected.spent} of ${expected.limitShown}`,
  );
  await expect(item).toContainText(expected.exceeded);
  await raiseBudget(page, folder);
  await expect(item).toContainText(
    `${String(expected.percentRaised)} % — ${expected.spent} of ${expected.raisedShown}`,
  );

  // And the next prompt goes through.
  await page.goBack();
  await expect(connectedStatus(page)).toBeVisible();
  await expect(turnsEnded(page, 2)).toBeVisible();
  await recordedTurn(page, expected.released);
  await expect(turnSummaries(page)).toHaveCount(3);
});

test('16·S-123 — creating a budget and raising its limit are both on /audit', async ({ page }) => {
  const folder = folderWith(suite.tree().gamma, {});
  const name = dailyBudgetOf(folder);
  await suite.openTab(folder);

  await openUsageSignedIn(page, budgets.user, usageAddress({ tab: 'budgets' }));
  await createBlockingBudget(page, folder);
  await raiseBudget(page, folder);
  await expect(budgetItem(page, name)).toContainText(`of ${expected.raisedShown}`);

  await page.goto(`${environment.webUrl}/audit`);
  const fact = (act: string): Locator =>
    page.getByRole('listitem', { name: new RegExp(`^${act}: ${literally(name)}, `) });
  await expect(fact('Budget created')).toContainText(
    `Limit ${expected.limitShown} · refuses new prompts`,
  );
  await expect(fact('Budget changed')).toContainText(
    `Limit ${expected.limitShown} → ${expected.raisedShown} · refuses new prompts`,
  );
});
