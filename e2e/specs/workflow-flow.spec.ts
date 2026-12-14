import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { emptyBoxBeforeEach } from '../fixtures/decisions';
import { environment } from '../fixtures/environment';
import { workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import { twoTabs } from '../fixtures/tabs';
import {
  activeWorkflow,
  readRun,
  said,
  startRun,
  withNoWorkflows,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 36 through the browser (B-32): the flow of a run — the node it is at drawn live to its end; a
 * failed node chosen, its error read and its remediation applied; the same remediation from two
 * tabs; a decision opening the flow at its step; an imported run drawn frozen; and the axe.
 *
 * The agent is the scripted one (plan 32): the tags in the prompts choose its recordings.
 */
test.describe.configure({ mode: 'serial' });

const flow = scenario('workflow-flow');
const expected = flow.expect as {
  flowTab: string;
  list: string;
  listLabel: string;
  states: { done: string; running: string; failed: string; notRun: string };
  node: string;
  remediations: string;
  retry: string;
  invalidOutput: string;
  applied: string;
  stale: string;
  seeInFlow: string;
  decisionTitle: string;
  imported: string;
  resumeHere: string;
};

const suite = workbenchSuite(flow.user);

withNoWorkflows(suite.user);
emptyBoxBeforeEach(suite.user);

const FIXTURES = path.join(import.meta.dirname, '..', 'fixtures', 'workflow-runs');

/** The flow tab of [runId], open in [page], drawn as the list of its steps. */
async function theFlow(page: Page, runId: string): Promise<void> {
  const address = `/workflows/runs/${encodeURIComponent(runId)}?tab=flow`;
  if (page.url() === 'about:blank') {
    await openSignedIn(page, flow.user, address);
  } else {
    await page.goto(`${environment.webUrl}${address}`);
  }
  await page.getByRole('button', { name: expected.list, exact: true }).click();
  await expect(page.getByRole('list', { name: expected.listLabel })).toBeVisible();
}

/** Step [name] in the list of steps of the flow. */
function step(page: Page, name: string): Locator {
  return page.locator(`[data-step="${name}"]`);
}

/** A failed run of the review whose first answer never fits: the run. */
async function aFailedReview(): Promise<string> {
  const workflow = await activeWorkflow(suite.user(), workflowText('review-with-retry'));
  const runId = await startRun(suite.user(), workflow.id, { folder: suite.tree().gamma });
  await expect
    .poll(async () => (await readRun(suite.user(), runId)).status, { timeout: 60_000 })
    .toBe('failed');
  return runId;
}

test(`${flow.id} — the node a run is at, drawn live to its end (S-154)`, async ({ page }) => {
  const text = [
    'format: remote-claude/workflow@1',
    'name: Live flow',
    'trigger: { on: manual }',
    'steps:',
    '  first: { action: wait, for: 6s }',
    '  tell: { action: notify, message: drawn live }',
    '',
  ].join('\n');
  const workflow = await activeWorkflow(suite.user(), text);
  const runId = await startRun(suite.user(), workflow.id);
  await theFlow(page, runId);

  await expect(step(page, 'first')).toContainText(expected.states.running);
  await expect(step(page, 'tell')).toContainText(expected.states.notRun);
  await expect(step(page, 'tell')).toContainText(expected.states.done, { timeout: 30_000 });
  await expect(step(page, 'first')).toContainText(expected.states.done);
});

test(`${flow.id} — a failed node chosen, its error read, its remediation applied; it goes on (S-155)`, async ({
  page,
}) => {
  const runId = await aFailedReview();
  await theFlow(page, runId);

  await expect(step(page, 'review')).toContainText(expected.states.failed);
  await step(page, 'review').click();
  const node = page.getByRole('region', { name: said(expected.node, { step: 'review' }) });
  await expect(node.getByText(expected.invalidOutput, { exact: false }).first()).toBeVisible();
  await expect(node.getByRole('button', { name: expected.resumeHere })).toHaveCount(0);
  await node
    .getByRole('group', { name: expected.remediations })
    .getByRole('button', { name: expected.retry, exact: true })
    .click();

  await expect(step(page, 'review')).toContainText(expected.states.done, { timeout: 30_000 });
  expect((await readRun(suite.user(), runId)).status).toBe('succeeded');
});

test(`${flow.id} — the same remediation from two tabs: the second is told it was handled, and by whom (S-124)`, async ({
  browser,
}) => {
  const runId = await aFailedReview();
  const { first, second, close } = await twoTabs(browser);
  for (const page of [first, second]) {
    await theFlow(page, runId);
    await step(page, 'review').click();
  }
  const retry = (page: Page) =>
    page
      .getByRole('region', { name: said(expected.node, { step: 'review' }) })
      .getByRole('group', { name: expected.remediations })
      .getByRole('button', { name: expected.retry, exact: true });

  // Both at once, as two people would: one applies, the other is told it was handled.
  await Promise.all([retry(first).click(), retry(second).click()]);
  await expect
    .poll(async () => (await readRun(suite.user(), runId)).remediations.length, { timeout: 30_000 })
    .toBe(1);
  // The one refused says what was applied, by whom and from where (plan 32's refusal).
  const told = async (page: Page) => page.getByText(expected.stale, { exact: false }).count();
  await expect.poll(async () => (await told(first)) + (await told(second))).toBe(1);
  await close();
});

test(`${flow.id} — a decision of a run opens its flow, the step of the decision chosen (S-156)`, async ({
  page,
}) => {
  const workflow = await activeWorkflow(suite.user(), workflowText('release-decision'));
  const runId = await startRun(suite.user(), workflow.id);
  await openSignedIn(page, flow.user, '/decisions');
  const card = page.getByRole('article').filter({ hasText: expected.decisionTitle });
  await expect(card).toHaveCount(1, { timeout: 60_000 });

  await card.getByRole('link', { name: expected.seeInFlow }).click();

  await expect(page).toHaveURL(new RegExp(`/workflows/runs/${runId}\\?.*node=ask`));
  await expect(
    page.getByRole('region', { name: said(expected.node, { step: 'ask' }) }),
  ).toBeVisible();
});

test(`${flow.id} — an imported run is drawn frozen, with no control (S-159)`, async ({ page }) => {
  const form = new FormData();
  // Its own package: `imported-run.zip` is the first import of the suite of plan 33 (S-145).
  const bytes = readFileSync(path.join(FIXTURES, 'flow-run.zip'));
  form.append('file', new Blob([bytes]), 'flow-run.zip');
  const response = await fetch(`${environment.backendUrl}/workflow-runs/import`, {
    method: 'POST',
    headers: { authorization: `Bearer ${suite.user().accessToken}` },
    body: form,
  });
  expect(response.status, await response.clone().text()).toBe(201);
  const body = (await response.json()) as { results: { created: { runId: string } | null }[] };
  const runId = body.results[0]?.created?.runId;
  expect(runId, 'the package became a run').toBeDefined();

  await theFlow(page, String(runId));
  await expect(page.getByText(expected.imported)).toBeVisible();
  await page.getByRole('list', { name: expected.listLabel }).getByRole('button').nth(1).click();
  await expect(page.getByRole('group', { name: expected.remediations })).toHaveCount(0);
  await expect(page.getByRole('button', { name: expected.resumeHere })).toHaveCount(0);
});

test(`${flow.id} — the flow tab passes the axe (S-151)`, async ({ page }) => {
  const runId = await aFailedReview();
  await theFlow(page, runId);
  await step(page, 'review').click();
  expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
});
