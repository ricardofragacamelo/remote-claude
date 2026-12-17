import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { scenario } from '../scenarios';
import { workbenchSuite } from '../fixtures/folder-tree';
import {
  createWorkflow,
  latestSource,
  openWorkflowEditor,
  said,
  withNoWorkflows,
} from '../fixtures/workflows';
import { violationsOn } from '../fixtures/page-checks';

/**
 * The form of a step through the browser (ADR-035): each field drawn by its type — a duration by its
 * parts and quick choices, a fallback chosen among the steps, the remediations as boxes —, each change
 * a change of the text, kept by saving; and the form under the axe in both themes.
 *
 * Serial: one user, and the workflows of each test are deleted after it.
 */
test.describe.configure({ mode: 'serial' });

const fields = scenario('workflow-editor-fields');
const expected = fields.expect as {
  readonly editorTitle: string;
  readonly formTitle: string;
  readonly duration: string;
  readonly readsHour: string;
  readonly timing: string;
  readonly whenExhausted: string;
  readonly gotoOption: string;
  readonly gotoStep: string;
  readonly retry: string;
  readonly save: string;
  readonly saved: string;
  readonly stepTab: string;
  readonly more: string;
  readonly themes: ('light' | 'dark')[];
};

const suite = workbenchSuite(fields.user);
withNoWorkflows(suite.user);

const TEXT = [
  'format: remote-claude/workflow@1',
  'name: Fields',
  'trigger: { on: manual }',
  'steps:',
  '  pause:',
  '    action: wait',
  '    for: 5m',
  '  tell:',
  '    action: notify',
  '    message: done',
  '',
].join('\n');

/** The editor of a new workflow, open on the form of its step `pause` — the workflow's id. */
async function formOfPause(page: Page): Promise<{ id: string; form: Locator }> {
  const workflow = await createWorkflow(suite.user(), TEXT);
  await openWorkflowEditor(page, fields.user, workflow.id);
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
  await page.locator('[data-node="pause"]').click();
  await page
    .getByRole('group', { name: 'Show' })
    .getByRole('button', { name: expected.stepTab })
    .click();
  const form = page.getByRole('form', { name: said(expected.formTitle, { step: 'pause' }) });
  await expect(form).toBeVisible();
  return { id: workflow.id, form };
}

/** Opens the section [name] of the form, when it is closed. */
async function openSection(form: Locator, name: string): Promise<void> {
  const header = form.getByRole('button', { name: new RegExp(`^${name}`) });
  if ((await header.getAttribute('aria-expanded')) === 'false') {
    await header.click();
  }
}

test(`${fields.id} — a duration, a fallback and a remediation set by their controls, kept by saving`, async ({
  page,
}) => {
  const { id, form } = await formOfPause(page);

  await openSection(form, expected.more);
  await form.getByRole('button', { name: '1h', exact: true }).click();
  await expect(form.getByText(expected.readsHour)).toBeVisible();

  await openSection(form, expected.timing);
  const exhausted = form.getByRole('combobox', { name: expected.whenExhausted, exact: true });
  await exhausted.selectOption({ label: expected.gotoOption });
  await form.getByRole('combobox', { name: expected.gotoStep }).selectOption('tell');
  await form
    .getByRole('checkbox', { name: new RegExp(`^${expected.retry}`) })
    .first()
    .check();

  await page.getByRole('button', { name: expected.save, exact: true }).click();
  await expect(page.getByText(expected.saved, { exact: true })).toBeVisible();
  const saved = await latestSource(suite.user(), id);
  expect(saved).toContain('for: 1h');
  expect(saved).toMatch(/onExhausted:\s*\n?\s*(\{\s*)?goto: tell/);
  expect(saved).toMatch(/remediations:\s*(\[\s*retry\s*\]|\n\s*- retry)/);
});

for (const theme of expected.themes) {
  test(`${fields.id} — the form of a step, every section open, passes the axe in the ${theme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const { form } = await formOfPause(page);
    await openSection(form, expected.more);
    await openSection(form, expected.timing);
    expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);
  });
}
