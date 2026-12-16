import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

import { callApi } from '../fixtures/api';
import { openSignedIn } from '../fixtures/auth';
import { workbenchSuite } from '../fixtures/folder-tree';
import {
  activeWorkflow,
  createWorkflow,
  onlyRunOnce,
  readRun,
  said,
  startRun,
  withNoWorkflows,
  workflowRow,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * What a workflow does without asking, and what limits it, through the browser: the review of an
 * activation (plan 36, D-52), and a run with no limit of time nor of cost (plan 32, D-84).
 *
 * Serial, and with no workflow before or after each test, as the rest of the workflows.
 */
test.describe.configure({ mode: 'serial' });

const limits = scenario('workflow-limits');
const expected = limits.expect as {
  screen: string;
  activate: string;
  activation: string;
  activateVersion: string;
  active: string;
  sensitive: string;
  groups: { runs: string; shell: string; edits: string; reads: string };
  noTimeLimit: string;
  noCostLimit: string;
  approvals: string;
  reordered: string;
  templatesScreen: string;
  model: string;
  folder: string;
  spec: string;
  verify: string;
  budget: string;
  run: string;
};

const suite = workbenchSuite(limits.user);

withNoWorkflows(suite.user);

/** What the group titled [title] of a review says, in order. */
function scopesOf(review: Locator, title: string): Locator {
  return review
    .locator('dl > div')
    .filter({ has: review.page().getByRole('term').filter({ hasText: title }) })
    .getByRole('code');
}

test('the review of an activation says each thing once, and keeps its buttons in reach (S-166)', async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  const { name } = await createWorkflow(suite.user(), workflowText('hands-work-out', folder));
  // Short enough for the review not to fit: its body scrolls, its buttons stay.
  await page.setViewportSize({ width: 1024, height: 600 });
  await openSignedIn(page, limits.user, '/workflows');
  const row = workflowRow(page, name);
  await row.getByRole('button', { name: expected.activate, exact: true }).click();

  const review = page.getByRole('dialog', { name: said(expected.activation, { name }) });
  const sensitive = review.getByRole('region', { name: expected.sensitive });
  await expect(scopesOf(sensitive, expected.groups.runs)).toHaveText(['npm run build']);
  await expect(scopesOf(sensitive, expected.groups.shell)).toHaveText(['git status', 'npm test']);
  await expect(scopesOf(sensitive, expected.groups.edits)).toHaveText([`${folder}/src`]);
  await expect(scopesOf(sensitive, expected.groups.reads)).toHaveText([folder]);
  await expect(sensitive.getByText(expected.noTimeLimit)).toBeVisible();
  await expect(sensitive.getByText(expected.noCostLimit)).toBeVisible();

  // A step opens on its own lines, as the text writes them.
  const step = sensitive.getByRole('group').filter({ hasText: 'build' }).first();
  const line = step.getByText(expected.reordered, { exact: true });
  await expect(step.getByText(expected.approvals)).toBeVisible();
  await expect(line).toBeHidden();
  await step.getByText('build', { exact: true }).click();
  await expect(line).toBeVisible();

  const activate = review.getByRole('button', { name: expected.activateVersion });
  await expect(activate).toBeInViewport({ ratio: 1 });
  await activate.click();
  await expect(row.getByRole('cell', { name: expected.active, exact: true })).toBeVisible();
});

test('a workflow that says no limits runs with none of time nor of cost (S-266)', async () => {
  const workflow = await activeWorkflow(suite.user(), workflowText('say-hello'));
  await startRun(suite.user(), workflow.id);

  const run = await onlyRunOnce(suite.user(), workflow.id, 'succeeded');
  expect(run.limits).toMatchObject({ timeoutMs: null, maxCostUsd: null });
});

test('a model runs with its budget left empty, and refuses a budget of zero (S-267)', async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  // The form offers the folders this person has open.
  await suite.openTab(folder);
  await openSignedIn(page, limits.user, '/workflows/run');
  await expect(
    page.getByRole('heading', { level: 1, name: expected.templatesScreen }),
  ).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${expected.model}`) }).click();
  await page.getByRole('combobox', { name: expected.folder }).selectOption(folder);
  await page.getByLabel(expected.spec).fill('spec.md');
  await page.getByLabel(expected.verify).fill('true');
  const budget = page.getByLabel(expected.budget);
  const run = page.getByRole('button', { name: expected.run, exact: true });

  await budget.fill('0');
  await run.click();
  await expect(budget).toHaveAttribute('aria-invalid', 'true');

  await budget.fill('');
  await run.click();
  await page.waitForURL(/\/workflows\/runs\/[^/]+$/);
  const runId = decodeURIComponent(String(page.url().split('/').at(-1)));
  expect((await readRun(suite.user(), runId)).limits).toMatchObject({
    timeoutMs: null,
    maxCostUsd: null,
  });

  // Nothing else would end it soon: what is proved is how it started.
  await callApi(suite.user(), `/workflow-runs/${encodeURIComponent(runId)}/abort`, {
    method: 'POST',
  });
});
