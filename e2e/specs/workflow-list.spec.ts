import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import {
  helpByItsIcon,
  scrollsSideways,
  violationsOn,
  widerThanThePage,
} from '../fixtures/page-checks';
import { workbenchSuite } from '../fixtures/folder-tree';
import {
  activeWorkflow,
  createWorkflow,
  fromTheRowMenu,
  newWorkflowBy,
  said,
  withNoWorkflows,
  workflowRow,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * The list of the workflows, through the browser (plan 32, D-85; plan 34, D-99): the models of the
 * product reached from it, what is deleted from it, and all of it on a phone.
 *
 * Serial, and with no workflow before or after each test, as the rest of the workflows.
 */
test.describe.configure({ mode: 'serial' });

const list = scenario('workflow-list');
const expected = list.expect as {
  screen: string;
  templatesScreen: string;
  template: string;
  back: string;
  model: string;
  customize: string;
  folder: string;
  delete: string;
  deleteOne: string;
  deleteMany: string;
  keep: string;
  selectAll: string;
  deleteSelected: string;
  empty: string;
  openEditor: string;
  why: string;
  editorTitle: string;
  longName: string;
};

const suite = workbenchSuite(list.user);
withNoWorkflows(suite.user);

/** The screen titled [name], on screen. */
async function onScreen(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

/** From the list to the models, and the one of the scenario customized: back in the list, marked. */
async function customized(page: Page, folder: string, name: string): Promise<void> {
  await newWorkflowBy(page, expected.template);
  await onScreen(page, expected.templatesScreen);
  await page.getByRole('button', { name: new RegExp(`^${expected.model}`) }).click();
  await page.getByRole('combobox', { name: expected.folder }).selectOption(folder);
  await page.getByRole('button', { name: expected.customize, exact: true }).click();
  await onScreen(page, expected.screen);
  await expect(workflowRow(page, name)).toHaveAttribute('aria-current', 'true');
}

test('a model customized twice from "New workflow" is two workflows, deleted one by its menu and the other by the selection (34·S-229, 32·S-276)', async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  await suite.openTab(folder);
  await openSignedIn(page, list.user, '/workflows');
  await onScreen(page, expected.screen);

  // The models have a way back, for who only came to look.
  await newWorkflowBy(page, expected.template);
  await page.getByRole('button', { name: expected.back, exact: true }).click();
  await onScreen(page, expected.screen);

  const second = `${expected.model} (2)`;
  await customized(page, folder, expected.model);
  await customized(page, folder, second);

  await fromTheRowMenu(page, second, expected.delete);
  const asking = page.getByRole('dialog', { name: said(expected.deleteOne, { name: second }) });
  await expect(asking.getByRole('button', { name: expected.keep })).toBeFocused();
  await asking.getByRole('button', { name: expected.delete, exact: true }).click();
  await expect(workflowRow(page, second)).toHaveCount(0);
  await expect(workflowRow(page, expected.model)).toBeVisible();

  await createWorkflow(suite.user(), workflowText('say-hello'));
  await page.reload();
  await page.getByRole('checkbox', { name: expected.selectAll }).check();
  await page.getByRole('button', { name: expected.deleteSelected }).click();
  await page
    .getByRole('dialog', { name: said(expected.deleteMany, { count: 2 }) })
    .getByRole('button', { name: expected.delete, exact: true })
    .click();
  await expect(page.getByText(expected.empty, { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText(expected.empty, { exact: true })).toBeVisible();
});

test('the list holds on a phone and on a desktop with its help open, with no sideways scroll and no axe violation in either theme (S-275)', async ({
  page,
}) => {
  const named = (name: string): string =>
    workflowText('say-hello').replace('name: Say hello', `name: ${JSON.stringify(name)}`);
  await activeWorkflow(suite.user(), named(expected.longName));
  await createWorkflow(suite.user(), named('Short'));
  await createWorkflow(suite.user(), named('Broken').replace('action: notify', 'action: nothing'));
  await openSignedIn(page, list.user, '/workflows');
  await expect(workflowRow(page, 'Short')).toBeVisible();

  const holds = async (): Promise<void> => {
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      expect(await scrollsSideways(page)).toBe(false);
      expect(await widerThanThePage(page)).toEqual([]);
      expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
    }
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await holds();
  // On a desktop the help narrows the list from its side: the columns leave, nothing is cut.
  await page.setViewportSize({ width: 1280, height: 800 });
  const help = page.getByRole('complementary');
  await helpByItsIcon(page, help);
  await holds();
  // The button of a state says it in one line, whatever the state.
  const invalid = workflowRow(page, 'Broken').getByRole('button', { name: expected.why });
  expect(await invalid.evaluate((button) => button.scrollHeight > button.clientHeight)).toBe(false);
  await page.getByRole('button', { name: 'Help for this screen' }).click();
  await expect(help).toHaveCount(0);

  // Everything a row does is reachable by touch: what the width takes away, the `⋯` still has.
  await page.setViewportSize({ width: 390, height: 844 });
  await fromTheRowMenu(page, expected.longName, expected.openEditor);
  await onScreen(page, expected.editorTitle);
});
