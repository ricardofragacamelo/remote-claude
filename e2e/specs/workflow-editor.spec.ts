import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { WorkflowVersion } from '@remote-claude/contracts';

import { callApi } from '../fixtures/api';
import { openSignedIn } from '../fixtures/auth';
import { workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import { twoTabs } from '../fixtures/tabs';
import {
  createWorkflow,
  newWorkflowBy,
  saveVersion,
  said,
  versionsOf,
  withNoWorkflows,
} from '../fixtures/workflows';
import type { SavedWorkflow } from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 36 through the browser (B-31): the editor of a workflow — steps added from the palette and
 * linked, the comment written by hand kept; the text and the drawing in step; a step renamed with
 * its references; the conflict of two tabs and its copy; the versions compared and restored; a test
 * that stops at a condition; and the axe.
 *
 * Serial: the workflows of each test are deleted after it, and two tabs share one user.
 */
test.describe.configure({ mode: 'serial' });

const editor = scenario('workflow-editor');
const expected = editor.expect as {
  editorTitle: string;
  text: string;
  tabs: { step: string; test: string; history: string };
  palette: { title: string; notify: string };
  modeText: string;
  form: { title: string; name: string; message: string };
  exits: { title: string; linkTo: string; link: string };
  list: string;
  listLabel: string;
  save: string;
  saved: string;
  unreadable: string;
  conflict: { title: string; copy: string };
  history: { compare: string; version: string; restore: string };
  assist: { actionHelp: string; notify: string };
  create: { blank: string; title: string; name: string; confirm: string; emptyHelp: string };
  test: {
    button: string;
    run: string;
    first: string;
    ended: string;
    path: string;
    otherwise: string;
  };
};

const suite = workbenchSuite(editor.user);

withNoWorkflows(suite.user);

/** A workflow of [steps], written by hand: a comment on top that the editor must keep. */
function handWritten(steps: string, head = ''): string {
  return [
    '# Written by hand — the editor keeps this line.',
    'format: remote-claude/workflow@1',
    'name: Built in the editor',
    'trigger: { on: manual }',
    head,
    'steps:',
    steps,
  ]
    .filter((line) => line !== '')
    .join('\n')
    .concat('\n');
}

const START = '  start:\n    action: notify\n    message: begin';

/** The text of version [number] of [workflowId], as saved. */
async function savedText(workflowId: string, number: number): Promise<string> {
  const response = await callApi(
    suite.user(),
    `/workflows/${workflowId}/versions/${String(number)}`,
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as WorkflowVersion).source;
}

/** The editor of [workflowId], open, its drawing shown as the list of steps. */
async function openEditor(page: Page, workflowId: string): Promise<void> {
  await openSignedIn(page, editor.user, `/workflows/${workflowId}/edit`);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
  await page.getByRole('button', { name: expected.list, exact: true }).click();
  await expect(page.getByRole('list', { name: expected.listLabel })).toBeVisible();
}

/** A workflow of [text], saved, and its editor open in [page]. */
async function editorOf(page: Page, text = handWritten(START)): Promise<SavedWorkflow> {
  const workflow = await createWorkflow(suite.user(), text);
  await openEditor(page, workflow.id);
  return workflow;
}

/** Chooses step [name] in the list of steps, and shows its form. */
async function choose(page: Page, name: string): Promise<Locator> {
  await page.locator(`[data-step="${name}"]`).click();
  return formOf(page, name);
}

/** The form of step [name], the one chosen — a step just added is, before the drawing has it. */
async function formOf(page: Page, name: string): Promise<Locator> {
  await page
    .getByRole('group', { name: 'Show' })
    .getByRole('button', { name: expected.tabs.step })
    .click();
  const form = page.getByRole('form', { name: said(expected.form.title, { step: name }) });
  await expect(form).toBeVisible();
  return form;
}

/**
 * Appends [text] at the end of the text of the workflow, as typed in it — one line: the editor
 * indents each new line by the one before, as a person typing would see it.
 */
async function appendText(page: Page, text: string): Promise<void> {
  await page.locator('.monaco-editor').first().click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText(text);
}

/** The text mode of the editor: the YAML beside the drawing (plan 39, D-05). */
async function textMode(page: Page): Promise<void> {
  await page.getByRole('button', { name: expected.modeText, exact: true }).click();
  await expect(page.locator('.monaco-editor').first()).toBeVisible();
}

/** Saves, and waits for the version it made. */
async function save(page: Page, version: number): Promise<void> {
  await page.getByRole('button', { name: expected.save, exact: true }).click();
  await expect(page.getByText(said(expected.saved, { version }))).toBeVisible();
}

test(`${editor.id} — steps added from the palette, linked and saved, the comment kept (S-147)`, async ({
  page,
}) => {
  const workflow = await editorOf(page);

  // The palette is always there; a click adds after the step chosen (plan 39, D-06).
  const palette = page.getByRole('region', { name: expected.palette.title });
  await choose(page, 'start');
  for (const name of ['notify', 'notify-2']) {
    await palette.getByRole('button', { name: new RegExp(`^${expected.palette.notify}`) }).click();
    const form = await formOf(page, name);
    await form.getByLabel(expected.form.message, { exact: true }).fill(`from ${name}`);
    await form.getByLabel(expected.form.message, { exact: true }).press('Tab');
  }
  await choose(page, 'start');
  const exits = page.getByRole('region', { name: said(expected.exits.title, { step: 'start' }) });
  await exits.getByLabel(expected.exits.linkTo).selectOption('notify');
  await exits.getByRole('button', { name: expected.exits.link }).click();
  await save(page, 2);

  const text = await savedText(workflow.id, 2);
  expect(text.startsWith('# Written by hand — the editor keeps this line.\n')).toBe(true);
  for (const line of [
    '  notify:',
    '  notify-2:',
    'message: from notify',
    'message: from notify-2',
    'next: notify',
  ]) {
    expect(text).toContain(line);
  }
});

test(`${editor.id} — a step written in the text is drawn; a broken text keeps the drawing (S-148)`, async ({
  page,
}) => {
  await editorOf(page);
  await textMode(page);
  // The drawing beside the text, as the list of its steps.
  await page.getByRole('button', { name: expected.list, exact: true }).click();

  await appendText(page, '  later: { action: notify, message: drawn }');
  await expect(page.locator('[data-step="later"]')).toBeVisible();

  await appendText(page, '\nbroken: [');
  await expect(page.getByText(expected.unreadable)).toBeVisible();
  await expect(page.locator('[data-step="later"]')).toBeVisible();

  await page.keyboard.press('Control+Z');
  await expect(page.getByText(expected.unreadable)).toHaveCount(0);
  await expect(page.locator('[data-step="later"]')).toBeVisible();
});

test(`${editor.id} — a step renamed in its form, its references with it (S-149)`, async ({
  page,
}) => {
  const steps = [
    START,
    '    next: tell',
    '  tell:',
    '    action: notify',
    "    message: 'after {{ steps.start.status }}'",
    '    next: start',
  ].join('\n');
  const workflow = await createWorkflow(
    suite.user(),
    handWritten(steps.replace('message: begin', 'message: begin\n    maxVisits: 2')),
  );
  await openEditor(page, workflow.id);

  const form = await choose(page, 'start');
  await form.getByLabel(expected.form.name, { exact: true }).fill('begin');
  await form.getByLabel(expected.form.name, { exact: true }).press('Tab');
  await expect(page.locator('[data-step="begin"]')).toBeVisible();
  await save(page, 2);

  const text = await savedText(workflow.id, 2);
  expect(text).toContain('  begin:');
  expect(text).toContain('next: begin');
  expect(text).toContain('steps.begin.status');
  expect(text).not.toContain('steps.start');
});

test(`${editor.id} — two tabs save the same workflow: the conflict, its diff, and the copy (S-88, S-150)`, async ({
  browser,
}) => {
  const workflow = await createWorkflow(suite.user(), handWritten(START));
  const { first, second, close } = await twoTabs(browser);
  await openEditor(first, workflow.id);
  await openEditor(second, workflow.id);
  await textMode(first);
  await textMode(second);

  await appendText(first, '  theirs: { action: notify, message: first }');
  await save(first, 2);

  await appendText(second, '  mine: { action: notify, message: second }');
  await second.getByRole('button', { name: expected.save, exact: true }).click();
  const conflict = second.getByRole('dialog', { name: expected.conflict.title });
  await expect(conflict).toBeVisible();
  await expect(conflict.locator('.monaco-diff-editor, textarea').first()).toBeVisible();
  await conflict.getByRole('button', { name: expected.conflict.copy }).click();

  // The copy is a workflow of its own, opened in the editor in place of the one in conflict.
  await expect.poll(() => second.url()).not.toContain(workflow.id);
  await expect(second).toHaveURL(/\/workflows\/[^/]+\/edit$/);
  expect(await versionsOf(suite.user(), workflow.id)).toEqual([2, 1]);
  await close();
});

test(`${editor.id} — the versions compared, and the first restored as the third (S-152)`, async ({
  page,
}) => {
  const workflow = await createWorkflow(suite.user(), handWritten(START));
  const saved = await saveVersion(
    suite.user(),
    workflow.id,
    handWritten(START.replace('begin', 'again')),
    1,
  );
  expect(saved.status).toBe(200);
  await openEditor(page, workflow.id);

  await page
    .getByRole('group', { name: 'Show' })
    .getByRole('button', { name: expected.tabs.history })
    .click();
  const versions = page.getByRole('region', { name: expected.tabs.history });
  await versions.getByLabel(said(expected.history.compare, { number: 1 })).check();
  await versions.getByLabel(said(expected.history.compare, { number: 2 })).check();
  await expect(versions.locator('.monaco-diff-editor').first()).toBeVisible();

  await versions
    .locator('[data-version="1"]')
    .getByRole('button', { name: expected.history.restore })
    .click();
  await expect.poll(() => versionsOf(suite.user(), workflow.id)).toEqual([3, 2, 1]);
  expect(await savedText(workflow.id, 3)).toContain('message: begin');
});

test(`${editor.id} — a test with batches stops at a condition, goes on by the branch chosen (S-153)`, async ({
  page,
}) => {
  const steps = [
    '  each:',
    '    action: foreach',
    '    items: [models, routes]',
    '    steps:',
    '      tell:',
    '        action: notify',
    "        message: 'batch {{ item }}'",
    '  review:',
    '    action: session.start',
    `    workspace: '${suite.tree().base}'`,
    '    permissions: ask-human',
    "    prompt: 'Review the batches'",
    '    output:',
    '      schema:',
    '        verdict: { enum: [approved, changes-requested] }',
    '    next:',
    '      - when: { steps.review.output.verdict: { equals: approved } }',
    '        goto: done',
    '      - goto: done',
    '  done:',
    '    action: notify',
    '    message: done',
  ].join('\n');
  const workflow = await createWorkflow(suite.user(), handWritten(steps));
  await openEditor(page, workflow.id);

  await page.getByRole('button', { name: expected.test.button, exact: true }).click();
  await page.getByRole('button', { name: expected.test.run }).click();
  const path = page.getByRole('list', { name: expected.test.path });
  await expect(path.getByText('batch models')).toBeVisible();
  await expect(path.getByText('Review the batches')).toBeVisible();
  await page.getByRole('button', { name: said(expected.test.otherwise, { to: 'done' }) }).click();
  await expect(page.getByText(expected.test.ended)).toBeVisible();
  await expect(path.locator('[data-step="done"]')).toBeVisible();
});

test(`${editor.id} — "New workflow" on an empty list makes one by its name and opens the editor (S-161, D-50)`, async ({
  page,
}) => {
  await openSignedIn(page, editor.user, '/workflows');
  await expect(page.getByText(expected.create.emptyHelp, { exact: true })).toBeVisible();

  await newWorkflowBy(page, expected.create.blank);
  const dialog = page.getByRole('dialog', { name: expected.create.title });
  await dialog.getByLabel(expected.create.name).fill('Made from the list');
  await dialog.getByRole('button', { name: expected.create.confirm }).click();

  await expect(page).toHaveURL(/\/workflows\/[^/]+\/edit$/);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
  await page.getByRole('button', { name: expected.list, exact: true }).click();
  await expect(page.getByRole('list', { name: expected.listLabel })).toBeVisible();
  await expect(page.locator('[data-step="start"]')).toBeVisible();

  const workflowId = /\/workflows\/([^/]+)\/edit$/.exec(page.url())?.[1] ?? '';
  expect(await versionsOf(suite.user(), workflowId)).toEqual([1]);
  const text = await savedText(workflowId, 1);
  expect(text).toContain('name: "Made from the list"\n');
  expect(text).toContain('    action: notify\n');
});

test(`${editor.id} — the text suggests the actions of the catalog and explains a field, by its own worker (S-68, D-47)`, async ({
  page,
}) => {
  await editorOf(page);
  await textMode(page);
  const text = page.locator('.monaco-editor').first();
  const token = (word: RegExp): Locator =>
    text.locator('.view-line span[class^="mtk"]', { hasText: word }).first();

  // Under the mouse, the help the catalog gives — what only the YAML worker answers.
  await token(/^action:?$/).hover();
  await expect(
    page.locator('.monaco-hover').filter({ hasText: expected.assist.actionHelp }),
  ).toBeVisible({ timeout: 15_000 });

  // Typed over, the value is suggested from the actions of the catalog.
  await token(/^notify$/).dblclick();
  await page.keyboard.type('no');
  await expect(text.locator('.suggest-widget')).toContainText(expected.assist.notify, {
    timeout: 15_000,
  });
  await page.keyboard.press('Escape');
});

test(`${editor.id} — the editor passes the axe, in both its modes (S-151)`, async ({ page }) => {
  await editorOf(page);
  expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
  await textMode(page);
  expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
});
