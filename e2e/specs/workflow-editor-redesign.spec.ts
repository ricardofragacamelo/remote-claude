import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import { createWorkflow, said, withNoWorkflows } from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 39 through the browser (B-20): the editor redesigned — the palette always there, its action
 * dragged onto the canvas and born valid, undone and redone by the bar; a text with a broken step
 * drawn by its sketch and fixed at once; and the axe on both modes, the assistant open, both themes.
 *
 * Serial: one user, and the workflows of each test are deleted after it.
 */
test.describe.configure({ mode: 'serial' });

const redesign = scenario('workflow-editor-redesign');
const expected = redesign.expect as {
  editorTitle: string;
  palette: string;
  notify: string;
  canvas: string;
  undo: string;
  redo: string;
  sketch: string;
  fixAll: string;
  valid: string;
  problems: string;
  modeText: string;
  assistant: string;
  themes: ('light' | 'dark')[];
};

const suite = workbenchSuite(redesign.user);
withNoWorkflows(suite.user);

/** A workflow of [steps], with its trigger and name. */
function text(steps: string): string {
  return [
    'format: remote-claude/workflow@1',
    'name: Redesigned',
    'trigger: { on: manual }',
    'steps:',
    steps,
    '',
  ].join('\n');
}

/** The editor of a workflow of [steps], open. */
async function editorOf(page: Page, steps: string): Promise<void> {
  const workflow = await createWorkflow(suite.user(), text(steps));
  await openSignedIn(page, redesign.user, `/workflows/${workflow.id}/edit`);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
}

const node = (page: Page, id: string) => page.locator(`[data-node="${id}"]`);

test(`${redesign.id} — an action dragged onto the canvas is born valid; the bar undoes and redoes it (S-97)`, async ({
  page,
}) => {
  await editorOf(page, '  start:\n    action: notify\n    message: begin');
  const canvas = page.getByRole('region', { name: said(expected.canvas, { name: 'Redesigned' }) });
  await expect(node(page, 'start')).toBeVisible();

  const palette = page.getByRole('region', { name: expected.palette });
  // Moved in steps, so the drag has begun before the drop even when the page is slow (plan 40, cycle 9).
  await palette
    .getByRole('button', { name: new RegExp(`^${expected.notify}`) })
    .dragTo(canvas, { steps: 10 });
  await expect(node(page, 'notify')).toBeVisible();
  // Born from its starter, the text stays valid.
  await expect(page.getByRole('button', { name: expected.valid, exact: true })).toBeVisible();

  await page.getByRole('button', { name: expected.undo }).click();
  await expect(node(page, 'notify')).toHaveCount(0);
  await page.getByRole('button', { name: expected.redo }).click();
  await expect(node(page, 'notify')).toBeVisible();
});

test(`${redesign.id} — a broken step is drawn marked, and its problems are fixed at once (S-98)`, async ({
  page,
}) => {
  await editorOf(page, '  ask:\n    action: decision.request\n    colour: red');

  await expect(page.getByText(expected.sketch)).toBeVisible();
  await expect(node(page, 'ask')).toBeVisible();
  await expect(
    page.getByRole('button', { name: said(expected.problems, { count: 3 }) }),
  ).toBeVisible();

  await page.getByRole('button', { name: said(expected.fixAll, { count: 3 }) }).click();
  await expect(page.getByRole('button', { name: expected.valid, exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(expected.sketch)).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
  test(`${redesign.id} — both modes, the assistant open, pass the axe (S-99, ${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await editorOf(
      page,
      '  start:\n    action: notify\n    message: begin\n    next: ask\n  ask:\n    action: decision.request',
    );
    await expect(node(page, 'ask')).toBeVisible();
    expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);

    await page.getByRole('button', { name: expected.assistant, exact: true }).click();
    await page.getByRole('button', { name: expected.modeText, exact: true }).click();
    await expect(page.locator('.monaco-editor').first()).toBeVisible();
    expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
  });
}
