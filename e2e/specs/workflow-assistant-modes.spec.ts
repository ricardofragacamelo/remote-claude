import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { type Locator, type Page, expect, test } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import {
  activeWorkflow,
  createWorkflow,
  latestSource,
  newWorkflowBy,
  onlyRunOnce,
  openWorkflowEditor,
  said,
  startRun,
  withNoWorkflows,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 41 through the browser (B-16): the workflow assistant in each situation — its proposal on the
 * drawing, the ready-made requests, a step and a file of the folder, a new workflow described, a
 * version reviewed before it is turned on, a run that failed, and the explanation kept as the
 * description.
 *
 * A ready-made request has words of its own, so the recording it replays is named by a comment of the
 * text it goes with (`assisted.yaml`); a request typed here names its own.
 *
 * Serial: one user, and the workflows of each test are deleted after it.
 */
test.describe.configure({ mode: 'serial' });

/** The words of the interface this suite reads, as its scenario names them. */
type Word =
  | 'editorTitle'
  | 'assistant'
  | 'panel'
  | 'folder'
  | 'start'
  | 'prompt'
  | 'send'
  | 'proposal'
  | 'valid'
  | 'apply'
  | 'applied'
  | 'save'
  | 'see'
  | 'preview'
  | 'applyPreview'
  | 'added'
  | 'removed'
  | 'changed'
  | 'explain'
  | 'explained'
  | 'useAsDescription'
  | 'describes'
  | 'description'
  | 'about'
  | 'menu'
  | 'chips'
  | 'tooLarge'
  | 'describe'
  | 'createTitle'
  | 'wish'
  | 'write'
  | 'make'
  | 'saveAndActivate'
  | 'review'
  | 'askReview'
  | 'high'
  | 'medium'
  | 'low'
  | 'seeStep'
  | 'fix'
  | 'cause';

const modes = scenario('workflow-assistant-modes');
const expected = modes.expect as Readonly<Record<Word, string>>;

const suite = workbenchSuite(modes.user);
withNoWorkflows(suite.user);

// Going to another screen inside the app ends the conversation of the editor; the ceiling of sessions
// is shared by the whole run.
test.afterEach(async ({ page }) => {
  await page.goto('about:blank');
});

const node = (page: Page, id: string): Locator => page.locator(`[data-node="${id}"]`);
const button = (within: Page | Locator, name: Word): Locator =>
  within.getByRole('button', { name: expected[name], exact: true });
const column = (page: Page): Locator => page.getByRole('region', { name: expected.panel });

/** The text of `assisted.yaml`, whose requests with no recording of their own replay [tag]. */
const assisted = (tag: string): string => workflowText('assisted').replace('__TAG__', tag);

/** The editor of [text], the assistant's column open on a folder of the test: the workflow and the folder. */
async function editorWith(
  page: Page,
  text: string,
): Promise<{ readonly id: string; readonly folder: string }> {
  const folder = suite.tree().gamma;
  await suite.openTab(folder);
  const workflow = await createWorkflow(suite.user(), text);
  await openWorkflowEditor(page, modes.user, workflow.id);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
  await button(page, 'assistant').click();
  await column(page).getByRole('combobox', { name: expected.folder }).selectOption(folder);
  return { id: workflow.id, folder };
}

/** The box of the next request. */
const box = (page: Page): Locator => page.getByRole('textbox', { name: expected.prompt });

/** Starts the conversation, and sends [request]. */
async function asked(page: Page, request: string): Promise<void> {
  await button(column(page), 'start').click();
  await box(page).fill(request);
  await page.keyboard.press('Enter');
}

/** The assistant's review of the version being turned on, asked. */
async function reviewed(page: Page): Promise<Locator> {
  await button(page, 'saveAndActivate').click();
  const review = page.getByRole('region', { name: expected.review });
  await button(review, 'askReview').click();
  await expect(review.getByRole('heading', { name: expected.high })).toBeVisible({
    timeout: 30_000,
  });
  return review;
}

const proposalOf = (page: Page): Locator => page.getByRole('article', { name: expected.proposal });

test(`${modes.id} — a proposal on the drawing with its three marks, and applied (S-89)`, async ({
  page,
}) => {
  const { id } = await editorWith(page, assisted('nothing'));
  await asked(page, '[fixture:builder-changes-turn] end with a good bye');
  await expect(proposalOf(page).getByText(expected.valid)).toBeVisible({
    timeout: 30_000,
  });
  await button(proposalOf(page), 'see').click();

  const preview = page.getByRole('region', { name: expected.preview });
  for (const [step, mark] of [
    ['bye', 'added'],
    ['old', 'removed'],
    ['start', 'changed'],
  ] as const) {
    await expect(node(page, step).locator(`[data-mark="${mark}"]`)).toBeVisible();
    await expect(preview.getByText(expected[mark] ?? '')).toBeVisible();
  }
  await expect(node(page, 'middle').locator('[data-mark]')).toHaveCount(0);

  await button(preview, 'applyPreview').click();
  await expect(preview).toBeHidden();
  await expect(node(page, 'bye')).toBeVisible();
  await expect(node(page, 'old')).toHaveCount(0);
  // Applied, never saved.
  expect(await latestSource(suite.user(), id)).toContain('  old:');
});

test(`${modes.id} — a ready-made request, a step asked about, a file that goes and one that does not (S-90)`, async ({
  page,
}) => {
  const { folder } = await editorWith(page, assisted('[fixture:builder-explain-turn]'));
  writeFileSync(join(folder, 'notes.md'), 'what the team wants to hear');
  writeFileSync(join(folder, 'huge.txt'), 'x'.repeat(64 * 1024 + 1));

  // With no conversation, the request opens one and goes.
  await button(column(page), 'explain').click();
  await expect(column(page).getByText(expected.explained)).toBeVisible({
    timeout: 30_000,
  });

  await node(page, 'middle').click({ button: 'right' });
  await page.getByRole('menuitem', { name: expected.about }).click();
  const chips = page.getByRole('list', { name: expected.chips });
  await expect(chips).toContainText('middle');

  await box(page).click();
  await page.keyboard.type('[fixture:builder-explain-turn] why this one? @notes');
  await page.getByRole('option', { name: /notes\.md/ }).click();
  await expect(chips).toContainText('notes.md');
  const sent = page.waitForResponse((response) => response.url().endsWith('/turns'));
  await button(column(page), 'send').click();
  const turn = (await (await sent).json()) as {
    turns: { focus: string; attachments: string[] }[];
  };
  expect(turn.turns.at(-1)).toMatchObject({ focus: 'middle', attachments: ['notes.md'] });
  await expect(box(page)).toBeEnabled({ timeout: 30_000 });
  await expect(chips).toHaveCount(0);

  await box(page).click();
  await page.keyboard.type('and this? @huge');
  await page.getByRole('option', { name: /huge\.txt/ }).click();
  await button(column(page), 'send').click();
  await expect(column(page).getByText(said(expected.tooLarge, { file: 'huge.txt' }))).toBeVisible();
  // Nothing went: the request is back in the box, with its file.
  await expect(box(page)).toHaveValue(/and this\?/);
  await expect(chips).toContainText('huge.txt');
});

test(`${modes.id} — a new workflow described, until its editor opens with the conversation (S-91)`, async ({
  page,
}) => {
  const { gamma: folder } = suite.tree();
  await suite.openTab(folder);
  await openSignedIn(page, modes.user, '/workflows');
  await newWorkflowBy(page, expected.describe);
  const dialog = page.getByRole('dialog', { name: expected.createTitle });
  await dialog
    .getByRole('textbox', { name: expected.wish })
    .fill('[fixture:builder-valid-turn] notify the team twice');
  await dialog.getByRole('combobox', { name: expected.folder }).selectOption(folder);
  await button(dialog, 'write').click();
  await expect(dialog.getByText(expected.valid)).toBeVisible({ timeout: 30_000 });
  await expect(node(page, 'bye')).toBeVisible();
  await button(dialog, 'make').click();

  await expect(page).toHaveURL(/\/workflows\/[^/]+\/edit/);
  await expect(node(page, 'bye')).toBeVisible();
  // The conversation goes on in the editor: its request, and the way to make another.
  await expect(column(page).getByText('notify the team twice')).toBeVisible();
  await expect(box(page)).toBeEnabled();
});

test(`${modes.id} — a version reviewed before it is turned on, a risk seen in the editor (S-92)`, async ({
  page,
}) => {
  await editorWith(page, assisted('[fixture:builder-review-turn]'));
  const review = await reviewed(page);
  for (const severity of ['medium', 'low'] as const) {
    await expect(review.getByRole('heading', { name: expected[severity] })).toBeVisible();
  }
  await review.getByRole('button', { name: said(expected.seeStep, { step: 'middle' }) }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(node(page, 'middle')).toHaveAttribute('aria-pressed', 'true');
});

test(`${modes.id} — a run that failed, explained and fixed by the assistant (S-92)`, async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  await suite.openTab(folder);
  const workflow = await activeWorkflow(suite.user(), workflowText('assisted-run'));
  const runId = await startRun(suite.user(), workflow.id, { folder });
  await onlyRunOnce(suite.user(), workflow.id, 'failed');

  await openSignedIn(page, modes.user, `/workflows/runs/${runId}`);
  await button(page, 'fix').click();
  await expect(page).toHaveURL(/\/edit\?/);
  // It starts by itself, in the folder of the step that failed.
  await expect(column(page).getByText(expected.cause)).toBeVisible({ timeout: 30_000 });
  await button(proposalOf(page), 'apply').click();
  await expect(button(proposalOf(page), 'applied')).toBeDisabled();
});

test(`${modes.id} — an explanation kept as the description, and nothing else changed (S-83, S-85)`, async ({
  page,
}) => {
  const text = assisted('[fixtures~:builder-explain-turn,builder-describe-turn]');
  const { id } = await editorWith(page, text);
  await button(column(page), 'explain').click();
  await button(column(page), 'useAsDescription').click({ timeout: 30_000 });
  await expect(proposalOf(page).getByText(expected.describes)).toBeVisible({
    timeout: 30_000,
  });
  await button(proposalOf(page), 'apply').click();
  await button(page, 'save').click();
  await expect
    .poll(() => latestSource(suite.user(), id))
    .toBe(
      text.replace('name: Assisted\n', `name: Assisted\ndescription: "${expected.description}"\n`),
    );
});

for (const theme of ['light', 'dark'] as const) {
  test(`${modes.id} — the preview and the review pass the axe (S-93, ${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await editorWith(page, assisted('[fixtures~:builder-changes-turn,builder-review-turn]'));
    await asked(page, 'end with a good bye');
    await button(proposalOf(page), 'see').click({ timeout: 30_000 });
    await expect(node(page, 'bye').locator('[data-mark]')).toBeVisible();
    expect(await violationsOn(page, ['wcag2a', 'wcag2aa']), 'the preview').toEqual([]);

    await reviewed(page);
    expect(await violationsOn(page, ['wcag2a', 'wcag2aa']), 'the review').toEqual([]);
  });
}
