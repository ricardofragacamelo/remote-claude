import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { workbenchSuite } from '../fixtures/folder-tree';
import { openSignedIn } from '../fixtures/auth';
import { callApi } from '../fixtures/api';
import { createWorkflow, said, versionsOf, withNoWorkflows } from '../fixtures/workflows';
import { violationsOn } from '../fixtures/page-checks';
import type { SavedWorkflow } from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 38 through the browser (B-17): the workflow assistant of the editor — a request answered with
 * a text the validation refuses, the loop sending it back, the valid proposal as a diff, applied and
 * saved; a proposal discarded; the session ended with the editor; and the axe. The fake engine
 * replays the answers a `[fixtures~:…]` request names, the correction of the loop included.
 *
 * Serial: one user, and the workflows of each test are deleted after it.
 */
test.describe.configure({ mode: 'serial' });

const builder = scenario('workflow-builder');
const expected = builder.expect as {
  editorTitle: string;
  list: string;
  listLabel: string;
  assistant: string;
  working: string;
  reading: string;
  folder: string;
  start: string;
  prompt: string;
  proposal: string;
  valid: string;
  apply: string;
  discard: string;
  save: string;
  saved: string;
  back: string;
  panel: string;
};

const suite = workbenchSuite(builder.user);
withNoWorkflows(suite.user);

// Leaving the editor inside the app ends its conversation; a reload would leave the session to its
// idle timeout — and the ceiling of sessions is shared by the whole run.
test.afterEach(async ({ page }) => {
  const back = page.getByRole('button', { name: expected.back });
  if (await back.isVisible()) {
    await back.click();
  }
});

const TEXT = [
  'format: remote-claude/workflow@1',
  'name: Asked of the assistant',
  'trigger: { on: manual }',
  'steps:',
  '  start:',
  '    action: notify',
  '    message: begin',
  '',
].join('\n');

/** The editor of a new workflow, open on the assistant, a conversation started in a folder of the test. */
async function assistantOf(page: Page): Promise<{ workflow: SavedWorkflow; folder: string }> {
  const folder = suite.tree().gamma;
  await suite.openTab(folder);
  const workflow = await createWorkflow(suite.user(), TEXT);
  await openSignedIn(page, builder.user, `/workflows/${workflow.id}/edit`);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
  await page.getByRole('button', { name: expected.list, exact: true }).click();
  // The assistant is a column, opened from the bar (plan 39, D-05).
  await page.getByRole('button', { name: expected.assistant, exact: true }).click();
  const panel = page.getByRole('region', { name: expected.panel });
  await panel.getByRole('combobox', { name: expected.folder }).selectOption(folder);
  await panel.getByRole('button', { name: expected.start, exact: true }).click();
  await expect(page.getByRole('textbox', { name: expected.prompt })).toBeEnabled();
  return { workflow, folder };
}

/** Sends [request] to the assistant. */
async function ask(page: Page, request: string): Promise<void> {
  const box = page.getByRole('textbox', { name: expected.prompt });
  await box.fill(request);
  await box.press('Enter');
}

/** The sessions of [folder] the assistant opened, as the list of live sessions says them. */
async function assistantSessions(folder: string): Promise<number> {
  const response = await callApi(
    suite.user(),
    `/sessions?${new URLSearchParams({ workspacePath: folder }).toString()}`,
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as { sessions: { origin: string }[] };
  return body.sessions.filter((session) => session.origin === 'builder').length;
}

test(`${builder.id} — a request answered broken, fixed by the loop, applied, drawn and saved (S-84, S-85)`, async ({
  page,
}) => {
  const { workflow } = await assistantOf(page);

  await ask(page, '[fixtures~:builder-broken-turn,builder-valid-turn] notify the team twice');

  const proposal = page.getByRole('article', { name: expected.proposal });
  await expect(proposal.getByText(expected.valid)).toBeVisible({ timeout: 30_000 });
  await expect(proposal.locator('.monaco-diff-editor')).toBeVisible();
  await proposal.getByRole('button', { name: expected.apply }).click();

  await expect(page.locator('[data-step="bye"]')).toBeVisible();
  await page.getByRole('button', { name: expected.save, exact: true }).click();
  await expect(page.getByText(said(expected.saved, { version: 2 }))).toBeVisible();
  expect([...(await versionsOf(suite.user(), workflow.id))].sort()).toEqual([1, 2]);
  const saved = await callApi(suite.user(), `/workflows/${workflow.id}/versions/2`);
  const { source } = (await saved.json()) as { source: string };
  expect(source).toContain('name: "Notify the team"');
  expect(source).toContain('message: "Done"');
});

test(`${builder.id} — a proposal discarded keeps the text; leaving the editor ends the session (S-86)`, async ({
  page,
}) => {
  const { folder } = await assistantOf(page);
  await expect.poll(() => assistantSessions(folder)).toBe(1);

  await ask(page, '[fixture:builder-valid-turn] notify the team');
  const proposal = page.getByRole('article', { name: expected.proposal });
  await expect(proposal.getByText(expected.valid)).toBeVisible({ timeout: 30_000 });
  await proposal.getByRole('button', { name: expected.discard }).click();

  await expect(proposal).toBeHidden();
  await expect(page.locator('[data-step="start"]')).toBeVisible();
  await expect(page.locator('[data-step="bye"]')).toHaveCount(0);

  await page.getByRole('button', { name: expected.back }).click();
  await expect.poll(() => assistantSessions(folder), { timeout: 15_000 }).toBe(0);
});

test(`${builder.id} — the work of the agent shows live, a file read and what it said, before the proposal (39·S-100)`, async ({
  page,
}) => {
  await assistantOf(page);
  const request = '[fixture:builder-reading-turn] notify the team';
  await ask(page, request);

  const column = page.getByRole('region', { name: expected.panel });
  await expect(column.getByText(expected.working)).toBeVisible({ timeout: 30_000 });
  await expect(column.getByText(expected.reading)).toBeVisible();
  // The request of the person in the place of the prompt the backend composed.
  await expect(column.getByText(request)).toBeVisible();
  await expect(column.getByText('workflow@1 language')).toHaveCount(0);
  const proposal = page.getByRole('article', { name: expected.proposal });
  await expect(proposal.getByText(expected.valid)).toBeVisible({ timeout: 30_000 });
});

test(`${builder.id} — the panel of the assistant passes the axe (S-87)`, async ({ page }) => {
  await assistantOf(page);
  await ask(page, '[fixture:builder-valid-turn] notify the team');
  await expect(
    page.getByRole('article', { name: expected.proposal }).getByText(expected.valid),
  ).toBeVisible({ timeout: 30_000 });

  expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
});
