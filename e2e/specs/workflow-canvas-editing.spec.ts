import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import {
  createWorkflow,
  latestSource,
  openWorkflowEditor,
  said,
  withNoWorkflows,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 40 through the browser (B-22): editing on the drawing — the "+" of a link, the menu of a node
 * and its keys, the lasso and a group, copy and paste between workflows, the search, a note, a
 * pattern, the direction, the mode Configuration, the history of the edits, a command of the
 * palette, the image, the focus and the zoom from afar — each a change of the text, kept by saving.
 *
 * Serial: one user, and the workflows of each test are deleted after it.
 */
test.describe.configure({ mode: 'serial' });

const editing = scenario('workflow-canvas-editing');
const expected = editing.expect as {
  readonly editorTitle: string;
  readonly canvas: string;
  readonly insert: string;
  readonly pickerSearch: string;
  readonly notify: string;
  readonly menu: string;
  readonly duplicate: string;
  readonly rename: string;
  readonly chosen: string;
  readonly wrapRepeat: string;
  readonly find: string;
  readonly found: string;
  readonly noteField: string;
  readonly patterns: string;
  readonly pattern: string;
  readonly toRight: string;
  readonly save: string;
  readonly saved: string;
  readonly modeConfig: string;
  readonly modeText: string;
  readonly modeDesign: string;
  readonly general: string;
  readonly name: string;
  readonly history: string;
  readonly opened: string;
  readonly turn: string;
  readonly export: string;
  readonly exportPng: string;
  readonly focus: string;
  readonly unfocus: string;
  readonly palette: string;
  readonly zoomOut: string;
  readonly themes: ('light' | 'dark')[];
};

const suite = workbenchSuite(editing.user);
withNoWorkflows(suite.user);

/** A workflow of [steps], named [name]. */
function text(steps: string, name = 'Canvas'): string {
  return [
    'format: remote-claude/workflow@1',
    `name: ${name}`,
    'trigger: { on: manual }',
    'steps:',
    steps,
    '',
  ].join('\n');
}

const CHAIN = [
  '  first:',
  '    action: notify',
  '    message: one',
  '  second:',
  '    action: notify',
  '    message: two',
  '  third:',
  '    action: notify',
  '    message: three',
].join('\n');

/**
 * The editor of a new workflow of [steps], open — its id. The first of a test signs in; one more
 * ([signedIn]) is opened by its address on the page already signed in.
 */
async function editorOf(
  page: Page,
  steps: string,
  name = 'Canvas',
  signedIn = false,
): Promise<string> {
  const workflow = await createWorkflow(suite.user(), text(steps, name));
  await openWorkflowEditor(page, editing.user, workflow.id, signedIn);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
  await expect(node(page, 'first')).toBeVisible();
  return workflow.id;
}

const node = (page: Page, id: string): Locator => page.locator(`[data-node="${id}"]`);

/** The text saved, after pressing Save. */
async function save(page: Page, id: string): Promise<string> {
  await page.getByRole('button', { name: expected.save, exact: true }).click();
  await expect(page.getByText(expected.saved, { exact: true })).toBeVisible();
  return latestSource(suite.user(), id);
}

test(`${editing.id} — a step on a link, duplicated, renamed and removed by its menu and keys (S-107)`, async ({
  page,
}) => {
  const id = await editorOf(page, CHAIN);

  const insert = page.getByRole('button', {
    name: said(expected.insert, { from: 'first', to: 'second' }),
  });
  await insert.click();
  await page.getByRole('searchbox', { name: expected.pickerSearch }).fill('notice');
  await page.getByRole('menuitem', { name: expected.notify }).click();
  await expect(node(page, 'notify')).toBeVisible();

  await page.getByRole('button', { name: said(expected.menu, { name: 'second' }) }).click();
  await page.getByRole('menuitem', { name: new RegExp(`^${expected.duplicate}`) }).click();
  await expect(node(page, 'second-2')).toBeVisible();

  await node(page, 'second-2').focus();
  await page.keyboard.press('F2');
  const field = page.getByRole('textbox', { name: said(expected.rename, { name: 'second-2' }) });
  await field.fill('copy');
  await field.press('Enter');
  await expect(node(page, 'copy')).toBeVisible();

  await node(page, 'copy').focus();
  await page.keyboard.press('Delete');
  await expect(node(page, 'copy')).toHaveCount(0);

  const saved = await save(page, id);
  expect(saved).toContain('  notify:');
  expect(saved.indexOf('  notify:')).toBeLessThan(saved.indexOf('  second:'));
});

test(`${editing.id} — the lasso wraps two steps in a group; steps copied go to another workflow (S-108, S-42)`, async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const id = await editorOf(page, CHAIN);

  // The lasso: Shift and a drag over the empty canvas around the first two steps.
  const first = await node(page, 'first').boundingBox();
  const second = await node(page, 'second').boundingBox();
  if (first === null || second === null) {
    throw new Error('the steps are not drawn');
  }
  await page.keyboard.down('Shift');
  await page.mouse.move(first.x - 30, first.y - 30);
  await page.mouse.down();
  await page.mouse.move(second.x + second.width + 30, second.y + second.height + 30, {
    steps: 8,
  });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByText(said(expected.chosen, { count: 2 }))).toBeVisible();

  await page.getByRole('button', { name: expected.wrapRepeat }).click();
  await expect(node(page, 'repeat')).toBeVisible();
  expect(await save(page, id)).toContain('action: repeat');

  await node(page, 'third').click();
  await page.keyboard.press('ControlOrMeta+C');
  await expect
    .poll(async () => String(await page.evaluate('navigator.clipboard.readText()')))
    .toContain('# remote-claude/workflow-steps@1');

  const other = await editorOf(page, CHAIN, 'Other', true);
  await node(page, 'first').click();
  await page.keyboard.press('ControlOrMeta+V');
  await expect(node(page, 'third-2')).toBeVisible();
  expect(await save(page, other)).toContain('  third-2:');
});

test(`${editing.id} — a step found, a note, a pattern and the direction, kept after saving (S-109)`, async ({
  page,
}) => {
  const id = await editorOf(page, CHAIN);

  await node(page, 'first').click();
  await page.keyboard.press('ControlOrMeta+F');
  await page.getByRole('searchbox', { name: expected.find }).fill('third');
  await page.keyboard.press('Enter');
  await expect(
    page.getByText(said(expected.found, { at: 1, of: 1 }), { exact: true }),
  ).toBeVisible();
  await expect(node(page, 'third')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');

  const pane = page.locator('.react-flow__pane');
  const box = await pane.boundingBox();
  if (box === null) {
    throw new Error('the canvas is not drawn');
  }
  await page.mouse.dblclick(box.x + box.width - 60, box.y + 40);
  await page.locator('[data-note]').first().dblclick();
  const note = page.getByRole('textbox', { name: expected.noteField });
  await note.fill('Check the ceiling');
  await note.blur();

  await page.getByRole('button', { name: expected.patterns }).click();
  await page.getByRole('button', { name: new RegExp(expected.pattern) }).click();
  await expect(node(page, 'decide')).toBeVisible();

  await page.getByRole('button', { name: expected.toRight }).click();

  const saved = await save(page, id);
  expect(saved).toContain('$direction: right');
  expect(saved).toContain('Check the ceiling');
  expect(saved).toContain('  decide:');

  await page.reload();
  await expect(page.locator('[data-note]')).toContainText('Check the ceiling');
});

test(`${editing.id} — Configuration, the history, a command, the image, the focus and the zoom (S-110, S-71)`, async ({
  page,
}) => {
  const id = await editorOf(page, CHAIN);

  await page.getByRole('button', { name: expected.modeConfig, exact: true }).click();
  const general = page.getByRole('region', { name: expected.general });
  const name = general.getByRole('textbox', { name: expected.name });
  await name.fill('Renamed');
  await name.blur();

  // Changed in the text, the form shows it when it comes back (S-71).
  await page.getByRole('button', { name: expected.modeText, exact: true }).click();
  await page.getByRole('button', { name: expected.modeConfig, exact: true }).click();
  await expect(general.getByRole('textbox', { name: expected.name })).toHaveValue('Renamed');
  await page.getByRole('button', { name: expected.modeDesign, exact: true }).click();

  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await palette.getByRole('combobox').fill(`>${expected.turn}`);
  await palette.getByRole('option', { name: expected.turn }).click();

  await page.getByRole('button', { name: expected.history }).click();
  await page.getByRole('menuitem', { name: expected.opened }).click();
  await expect.poll(() => save(page, id)).toContain('name: Canvas');

  await page.getByRole('button', { name: expected.export }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: expected.exportPng }).click();
  expect((await download).suggestedFilename()).toMatch(/^Canvas-v\d+\.png$/);

  await page.getByRole('button', { name: expected.focus }).click();
  await expect(page.getByRole('region', { name: expected.palette })).toHaveCount(0);
  await page.getByRole('button', { name: expected.unfocus }).click();

  for (let press = 0; press < 6; press += 1) {
    await page.getByRole('button', { name: new RegExp(expected.zoomOut, 'i') }).click();
  }
  await expect(node(page, 'first').locator('[data-form]')).not.toHaveAttribute('data-form', 'full');
});

for (const theme of ['light', 'dark'] as const) {
  test(`${editing.id} — the three modes pass the axe (S-111, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await editorOf(page, CHAIN);
    expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
    for (const mode of [expected.modeText, expected.modeConfig]) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
    }
  });
}
