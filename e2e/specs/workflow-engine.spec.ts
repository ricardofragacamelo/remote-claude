import fs from 'node:fs';

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { openedSessionOf, panelOf, showSessions } from '../fixtures/claude-panel';
import { decisionCard, forgetDecisions, startingWith } from '../fixtures/decisions';
import { sessionsOpened, workbenchSuite } from '../fixtures/folder-tree';
import { sessionInTab } from '../fixtures/workbench';
import {
  activeWorkflow,
  createWorkflow,
  fromTheRowMenu,
  newWorkflowBy,
  said,
  withNoWorkflows,
  onlyRunOnce,
  readRun,
  runsOf,
  saveVersion,
  startRun,
  versionsOf,
  workflowFile,
  workflowRow,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 32 through the browser (B-45): the workflows — saved, reviewed, turned on, started by hand or
 * by a fact of a session, followed, steered and remedied from their panel.
 *
 * The agent behind them is the scripted one: each step that opens a session names its recording in
 * the prompt, and a step retried or visited again names the sequence of them it goes through
 * (`[fixtures:first,then]`) — the same prompt, another answer, as a retry looks from outside.
 *
 * Serial, and with no workflow before or after each test: a workflow left on would start runs in the
 * tests after it, and the global switch left on would hold them. The 412 of two tabs is proved
 * through the API (D-75): the web has no editor of the text until plan 36.
 */
test.describe.configure({ mode: 'serial' });

const engine = scenario('workflow-engine');
const expected = engine.expect as {
  screen: string;
  runScreen: string;
  runsScreen: string;
  decisionsScreen: string;
  import: string;
  importTitle: string;
  importFile: string;
  preview: string;
  files: string;
  valid: string;
  same: string;
  target: string;
  states: { active: string; inactive: string };
  activate: string;
  activation: string;
  activateVersion: string;
  versionText: string;
  sensitive: string;
  run: string;
  runTitle: string;
  export: string;
  inputs: { folder: string; topic: string; topicValue: string };
  loopTimeline: string[];
  statuses: { succeeded: string; failed: string; waiting: string; paused: string; stopped: string };
  controls: { pause: string; resume: string; stop: string; continue: string };
  sessions: { running: string; open: string };
  badge: string;
  decision: { title: string; option: string; answer: string; tab: string; answered: string };
  errors: { tab: string; invalidOutput: string; retry: string; applied: string; skipItem: string };
  changed: { code: string; messageKey: string };
  pause: {
    more: string;
    paused: string;
    switch: string;
    title: string;
    confirm: string;
    resume: string;
    held: string;
    close: string;
  };
  runsCaption: string;
};

const suite = workbenchSuite(engine.user);
const opened = sessionsOpened(suite.user);

withNoWorkflows(suite.user);

/** The screen of the workflows, signed in, its title on screen. */
async function theWorkflows(page: Page): Promise<void> {
  await openSignedIn(page, engine.user, '/workflows');
  await expect(page.getByRole('heading', { level: 1, name: expected.screen })).toBeVisible();
}

/** The state a row says its workflow is in. */
function stateOf(row: Locator, state: string): Locator {
  return row.getByRole('cell', { name: state, exact: true });
}

/** The status of the run on screen — the first line of the head of its panel. */
function statusOf(page: Page): Locator {
  return page.getByRole('definition').first();
}

/** A control of the run on screen. */
function control(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true });
}

/** The panel of [runId], signed in. */
async function theRun(page: Page, runId: string): Promise<void> {
  await openSignedIn(page, engine.user, `/workflows/runs/${runId}`);
  await expect(page.getByRole('heading', { level: 1, name: expected.runScreen })).toBeVisible();
}

/** Opens the form of [name] from its row, and runs it with what [fill] writes in it. */
async function runFromTheForm(
  page: Page,
  name: string,
  fill: (form: Locator) => Promise<void> = () => Promise.resolve(),
): Promise<Locator> {
  await workflowRow(page, name).getByRole('button', { name: expected.run, exact: true }).click();
  const form = page.getByRole('dialog', { name: said(expected.runTitle, { name }) });
  await fill(form);
  await form.getByRole('button', { name: expected.run, exact: true }).click();
  return form;
}

/** The import dialog, opened, [file] chosen and previewed. */
async function importPreviewed(page: Page, file: string): Promise<Locator> {
  await newWorkflowBy(page, expected.import);
  const importing = page.getByRole('dialog', { name: expected.importTitle });
  await importing.getByLabel(expected.importFile).setInputFiles(file);
  await importing.getByRole('button', { name: expected.preview }).click();
  await expect(importing.getByRole('list', { name: expected.files })).toBeVisible();
  return importing;
}

/** Confirms an import, and waits for the dialog to close. */
async function imported(importing: Locator): Promise<void> {
  await importing.getByRole('button', { name: expected.import, exact: true }).click();
  await expect(importing).toHaveCount(0);
}

test(`${engine.id} — a .yaml imported after its preview, activated reading its text, run from its form to success (S-221)`, async ({
  page,
}) => {
  const name = 'Review until approved';
  const folder = suite.tree().gamma;
  await suite.openTab(folder);
  await theWorkflows(page);

  const importing = await importPreviewed(page, workflowFile('review-until-approved'));
  const preview = importing.getByRole('listitem');
  await expect(preview).toContainText(`review-until-approved.yaml — ${name}`);
  // Valid — with the warnings of good practice it may carry, which never stop an import (plan 42).
  await expect(preview.getByText(new RegExp(`^${expected.valid}( · |$)`))).toBeVisible();
  await imported(importing);

  // Nothing imported is ever on: it is turned on once its text was read.
  const row = workflowRow(page, name);
  await expect(stateOf(row, expected.states.inactive)).toBeVisible();
  await row.getByRole('button', { name: expected.activate, exact: true }).click();
  const review = page.getByRole('dialog', { name: said(expected.activation, { name }) });
  await expect(review.getByLabel(expected.versionText)).toContainText('maxVisits: 3');
  await expect(review.getByRole('region', { name: expected.sensitive })).toContainText(
    'permissions: rules-only',
  );
  await review.getByRole('button', { name: expected.activateVersion }).click();
  await expect(stateOf(row, expected.states.active)).toBeVisible();

  await runFromTheForm(page, name, async (form) => {
    await form.getByRole('combobox', { name: expected.inputs.folder }).selectOption(folder);
    await form
      .getByRole('textbox', { name: expected.inputs.topic })
      .fill(expected.inputs.topicValue);
  });

  // The panel of the run it started: the reviewer asked for changes once, then approved.
  await expect(page.getByRole('heading', { level: 1, name: expected.runScreen })).toBeVisible();
  await expect(statusOf(page)).toHaveText(expected.statuses.succeeded, { timeout: 30_000 });
  for (const line of expected.loopTimeline) {
    await expect(page.getByText(line, { exact: true })).toBeVisible();
  }
});

test(`${engine.id} — a turn ended in the folder starts the automatic review, and its session wears the badge (S-222)`, async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  const workflow = await activeWorkflow(suite.user(), workflowText('review-after-turn', folder));
  await suite.openTab(folder);

  // The person's own session, whose first turn ends — the fact the workflow waits for.
  opened(await sessionInTab(page, engine.user, folder));
  const run = await onlyRunOnce(suite.user(), workflow.id, 'succeeded');
  expect(run.steps.map((step) => step.step)).toEqual(['review', 'notify-ok']);
  const reviewer = String(run.steps[0]?.session?.id);
  opened(reviewer);

  const badge = said(expected.badge, { name: workflow.name });
  await showSessions(page);
  const row = page
    .getByRole('region', { name: new RegExp(`^${expected.sessions.running}`) })
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: badge }) });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: new RegExp(`^${expected.sessions.open}`) }).click();

  // Opened, it wears the badge in its header too — beside the row of the Sessions view still shown.
  expect(await openedSessionOf(page)).toBe(reviewer);
  await expect(panelOf(page).getByRole('link', { name: badge })).toHaveCount(2);
});

test(`${engine.id} — a decision of a run waits in the decision box, and answering it wakes the run (S-223)`, async ({
  page,
}) => {
  await forgetDecisions(suite.user().userId);
  const workflow = await activeWorkflow(suite.user(), workflowText('release-decision'));
  const runId = await startRun(suite.user(), workflow.id);
  await theRun(page, runId);
  await expect(statusOf(page)).toHaveText(expected.statuses.waiting);

  await page.goto('/decisions');
  await expect(
    page.getByRole('heading', { level: 1, name: expected.decisionsScreen }),
  ).toBeVisible();
  const card = decisionCard(page, expected.decision.title);
  await card.getByRole('radio', { name: startingWith(expected.decision.option) }).check();
  await card.getByRole('button', { name: expected.decision.answer, exact: true }).click();
  await expect(card.getByRole('button', { name: expected.decision.answer })).toHaveCount(0);

  await page.goto(`/workflows/runs/${runId}`);
  await expect(statusOf(page)).toHaveText(expected.statuses.succeeded);
  await page.getByRole('tab', { name: expected.decision.tab }).click();
  await expect(page.getByText(expected.decision.answered, { exact: true })).toBeVisible();
});

test(`${engine.id} — a run paused, resumed and stopped from its panel, each at its safe point (S-224)`, async ({
  page,
}) => {
  const workflow = await activeWorkflow(suite.user(), workflowText('wait-twice'));
  await theWorkflows(page);
  await runFromTheForm(page, workflow.name);
  await expect(statusOf(page)).toHaveText(expected.statuses.waiting);

  // Asked during the first wait, the pause holds until it ends — and can be taken back meanwhile.
  await control(page, expected.controls.pause).click();
  await expect(control(page, expected.controls.resume)).toBeVisible();
  await expect(statusOf(page)).toHaveText(expected.statuses.paused, { timeout: 30_000 });

  await control(page, expected.controls.resume).click();
  await expect(page.getByText(/^#2 second — /)).toBeVisible();
  await expect(statusOf(page)).toHaveText(expected.statuses.waiting);

  // Stopped at the end of the second wait: the notice after it never goes.
  await control(page, expected.controls.stop).click();
  await expect(statusOf(page)).toHaveText(expected.statuses.stopped, { timeout: 30_000 });
  await expect(control(page, expected.controls.continue)).toBeVisible();
  await expect(page.getByText(/^#3 /)).toHaveCount(0);
});

test(`${engine.id} — an output that does not fit fails the step with invalidOutput, and a retry succeeds (S-225)`, async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  const workflow = await activeWorkflow(suite.user(), workflowText('review-with-retry'));
  const runId = await startRun(suite.user(), workflow.id, { folder });
  await theRun(page, runId);
  await expect(statusOf(page)).toHaveText(expected.statuses.failed, { timeout: 30_000 });

  await page.getByRole('tab', { name: expected.errors.tab }).click();
  const errors = page.getByRole('tabpanel', { name: expected.errors.tab });
  // The error says the step it failed at, then what happened (plan 34, F7).
  await expect(
    errors.getByText(`review: ${expected.errors.invalidOutput}`, { exact: true }),
  ).toBeVisible();
  // A step outside every batch has no batch to skip (plan 34, D-98).
  await expect(errors.getByRole('button', { name: expected.errors.skipItem })).toHaveCount(0);
  await errors.getByRole('button', { name: expected.errors.retry, exact: true }).click();

  await expect(statusOf(page)).toHaveText(expected.statuses.succeeded, { timeout: 30_000 });
  await expect(errors.getByRole('status')).toHaveText(expected.errors.applied);
  expect((await readRun(suite.user(), runId)).steps.map((step) => step.attempt)).toEqual([1, 2]);
});

test(`${engine.id} — two tabs saving over one version: the second gets 412 with the version saved since and the diff (S-226, D-75)`, async () => {
  const text = workflowText('say-hello');
  const workflow = await createWorkflow(suite.user(), text);
  const fromTab = (tab: string): string =>
    text.replace('Hello from a workflow.', `Hello from the ${tab} tab.`);

  const first = await saveVersion(suite.user(), workflow.id, fromTab('first'), 1);
  expect(first.status, await first.clone().text()).toBe(200);
  const second = await saveVersion(suite.user(), workflow.id, fromTab('second'), 1);
  expect(second.status).toBe(412);

  const { error } = (await second.json()) as {
    error: { code: string; messageKey: string; params: { currentVersion: number; diff: string } };
  };
  expect(error).toMatchObject({ ...expected.changed, params: { currentVersion: 2 } });
  expect(error.params.diff).toMatch(/^-.*Hello from the first tab\.$/m);
  expect(error.params.diff).toMatch(/^\+.*Hello from the second tab\.$/m);
  expect(await versionsOf(suite.user(), workflow.id)).toEqual([2, 1]);
});

test(`${engine.id} — a workflow exported and imported back creates no version (S-227)`, async ({
  page,
}, testInfo) => {
  const text = workflowText('review-until-approved');
  const workflow = await activeWorkflow(suite.user(), text);
  await theWorkflows(page);

  const downloading = page.waitForEvent('download');
  await fromTheRowMenu(page, workflow.name, expected.export);
  const download = await downloading;
  const file = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(file);
  expect(fs.readFileSync(file, 'utf8')).toBe(text);

  const importing = await importPreviewed(page, file);
  await expect(importing.getByRole('listitem')).toContainText(expected.same);
  await expect(importing.getByRole('combobox', { name: expected.target })).toHaveValue(workflow.id);
  await imported(importing);

  expect(await versionsOf(suite.user(), workflow.id)).toEqual([1]);
  await expect(workflowRow(page, workflow.name)).toHaveCount(1);
  await expect(stateOf(workflowRow(page, workflow.name), expected.states.active)).toBeVisible();
});

test(`${engine.id} — with every workflow paused, a run asked for waits in the queue, and resuming runs it (S-228)`, async ({
  page,
}) => {
  const workflow = await activeWorkflow(suite.user(), workflowText('say-hello'));
  await theWorkflows(page);

  await page.getByRole('button', { name: expected.pause.more, exact: true }).click();
  await page.getByRole('menuitem', { name: expected.pause.switch }).click();
  const asking = page.getByRole('dialog', { name: expected.pause.title });
  await asking.getByRole('button', { name: expected.pause.confirm }).click();
  await expect(
    page.getByRole('button', { name: said(expected.pause.resume, { held: 0 }) }),
  ).toBeVisible();

  await expect(page.getByText(expected.pause.paused)).toBeVisible();

  const form = await runFromTheForm(page, workflow.name);
  await expect(form.getByRole('status')).toHaveText(expected.pause.held);
  await form.getByRole('button', { name: expected.pause.close }).click();
  expect(await runsOf(suite.user(), workflow.id)).toEqual([]);

  await page.getByRole('button', { name: said(expected.pause.resume, { held: 1 }) }).click();
  await expect(page.getByText(expected.pause.paused)).toHaveCount(0);
  await onlyRunOnce(suite.user(), workflow.id, 'succeeded');

  await page.goto('/workflows/runs');
  await expect(page.getByRole('heading', { level: 1, name: expected.runsScreen })).toBeVisible();
  await expect(
    page
      .getByRole('list', { name: expected.runsCaption })
      .getByRole('listitem')
      .filter({ has: page.getByRole('button', { name: workflow.name }) }),
  ).toContainText(expected.statuses.succeeded);
});
