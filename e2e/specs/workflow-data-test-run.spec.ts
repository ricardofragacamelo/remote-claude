import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import { environment } from '../fixtures/environment';
import { workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import {
  activeVersion,
  activeWorkflow,
  compareVersions,
  createWorkflow,
  readRun,
  runsOf,
  said,
  saveVersion,
  startRun,
  versionText,
  withNoWorkflows,
} from '../fixtures/workflows';
import type { SavedWorkflow } from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 42 through the browser (B-23): writing, testing, running and comparing without leaving the
 * editor of a workflow — the available data and the completion, a test from a step and a simulated
 * failure, the test cases, the draft that survives a closed tab, a warning corrected, a run started
 * and followed from the editor, where it fails most, the estimate, the permissions, two versions
 * compared, an activation reviewed with its drawing, the previous version back, and the timeline of a
 * run with batches — with the axe over the new views.
 *
 * The workflows that run are notices only, ending in a moment with no agent; a session appears only
 * where nothing runs — in a test, or in the permissions.
 * Serial, with no workflow before each test.
 */
test.describe.configure({ mode: 'serial' });

const plan = scenario('workflow-data-test-run');
const expected = plan.expect as {
  editorTitle: string;
  show: string;
  tabs: { step: string; test: string; history: string; permissions: string };
  list: string;
  listLabel: string;
  modeText: string;
  save: string;
  saved: string;
  valid: string;
  form: { title: string; prompt: string };
  data: { title: string; inserted: string };
  test: {
    button: string;
    title: string;
    run: string;
    runFrom: string;
    from: string;
    addFailure: string;
    unfail: string;
    path: string;
    simulated: string;
    ended: string;
    failed: string;
  };
  cases: {
    name: string;
    expect: string;
    save: string;
    runAll: string;
    list: string;
    passed: string;
    diverged: string;
  };
  draft: { found: string; recover: string };
  problems: { title: string; loop: string; fix: string };
  run: {
    button: string;
    form: string;
    confirm: string;
    topic: string;
    mode: string;
    back: string;
  };
  failures: { toggle: string; runs: string };
  estimate: string;
  permissions: { title: string; session: string };
  history: {
    compare: string;
    compareAction: string;
    compareTitle: string;
    drawing: string;
    close: string;
    activate: string;
    back: string;
  };
  activation: { title: string; drawing: string; confirm: string };
  gantt: { tab: string; title: string };
};

const suite = workbenchSuite(plan.user);
withNoWorkflows(suite.user);

const WCAG = ['wcag2a', 'wcag2aa'] as const;

/** A workflow of notices, by hand: [steps] under a topic asked at the start. */
function notices(name: string, steps: string, extra = ''): string {
  return [
    'format: remote-claude/workflow@1',
    `name: ${name}`,
    'trigger: { on: manual }',
    'inputs:',
    '  topic: { type: text, label: Topic, required: true, example: the login form }',
    extra,
    'steps:',
    steps,
  ]
    .filter((line) => line !== '')
    .join('\n')
    .concat('\n');
}

/** Three batches of a notice, then a last notice — what a run with batches is made of. */
const BATCHES = [
  '  each:',
  '    action: foreach',
  '    steps:',
  "      tell: { action: notify, message: 'batch {{ item }}' }",
  '    items: [models, routes, screens]',
].join('\n');

/** A notice, then a session whose prompt is a template — what the data are inserted into. */
function noticeThenSession(): string {
  return [
    '  first:',
    '    action: notify',
    '    message: begin',
    '  tell:',
    '    action: session.start',
    `    workspace: '${suite.tree().base}'`,
    '    permissions: ask-human',
    "    prompt: 'about '",
  ].join('\n');
}

/** The editor of [workflowId], open on [page] — signed in the first time. */
async function openEditor(page: Page, workflowId: string, signedIn = false): Promise<void> {
  const address = `/workflows/${workflowId}/edit`;
  if (signedIn) {
    await page.goto(`${environment.webUrl}${address}`);
  } else {
    await openSignedIn(page, plan.user, address);
  }
  await expect(page.getByRole('heading', { level: 1, name: expected.editorTitle })).toBeVisible();
}

/** The drawing as the list of its steps — what a test clicks without a canvas in the way. */
async function asList(page: Page): Promise<void> {
  await page.getByRole('button', { name: expected.list, exact: true }).click();
  await expect(page.getByRole('list', { name: expected.listLabel })).toBeVisible();
}

/** A tab of the inspector, shown. */
async function showTab(page: Page, tab: string): Promise<void> {
  await page.getByRole('group', { name: expected.show }).getByRole('button', { name: tab }).click();
}

/** The text mode of the editor: the YAML beside the drawing. */
async function textMode(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: expected.modeText, exact: true }).click();
  const text = page.locator('.monaco-editor').first();
  await expect(text).toBeVisible();
  return text;
}

/** The test panel, open by "Test" of the bar — from any mode, as a person does. */
async function testPanel(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: expected.test.button, exact: true }).click();
  const panel = page.getByRole('region', { name: expected.test.title, exact: true });
  await expect(panel).toBeVisible();
  return panel;
}

/** [count] runs of [workflowId] by hand, each finished. */
async function ranTimes(workflowId: string, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const id = await startRun(suite.user(), workflowId, { topic: `round ${String(index)}` });
    await expect
      .poll(async () => (await readRun(suite.user(), id)).status, { timeout: 30_000 })
      .toBe('succeeded');
    ids.push(id);
  }
  return ids;
}

test(`${plan.id} — a value from the available data and from the completion, a test from a step and a simulated failure (S-129)`, async ({
  page,
}) => {
  const workflow = await createWorkflow(
    suite.user(),
    notices('Data and test', noticeThenSession()),
  );
  await openEditor(page, workflow.id);
  await asList(page);

  // The available data of `tell`: a click puts the value where the cursor of its prompt is.
  await page.locator('[data-step="tell"]').click();
  await showTab(page, expected.tabs.step);
  const form = page.getByRole('form', { name: said(expected.form.title, { step: 'tell' }) });
  const prompt = form.getByLabel(expected.form.prompt, { exact: true });
  await prompt.click();
  await prompt.press('End');
  const data = page.getByRole('region', { name: expected.data.title });
  await data.getByRole('button', { name: /inputs\.topic/ }).click();
  await expect(prompt).toHaveValue(/inputs\.topic/);
  await expect(
    data.getByText(said(expected.data.inserted, { value: '{{ inputs.topic }}' })),
  ).toBeVisible();
  expect(await violationsOn(page, WCAG)).toEqual([]);

  // In the text, inside `{{ }}`, the completion offers the same scope.
  const text = await textMode(page);
  await text.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText("  later: { action: notify, message: 'x ");
  await page.keyboard.type('{{ ');
  await page.keyboard.press('Control+Space');
  await expect(text.locator('.suggest-widget')).toContainText('inputs.topic', { timeout: 15_000 });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Z');

  // A test that begins at `tell` never walks `first`.
  const panel = await testPanel(page);
  await panel.getByLabel(expected.test.from).selectOption('tell');
  await panel.getByRole('button', { name: said(expected.test.runFrom, { step: 'tell' }) }).click();
  const path = panel.getByRole('list', { name: expected.test.path });
  await expect(path.locator('[data-step="tell"]')).toBeVisible();
  await expect(path.locator('[data-step="first"]')).toHaveCount(0);

  // `tell` failing on purpose: the way of error, marked as simulated — never as a real failure.
  await panel.getByLabel(expected.test.addFailure).selectOption('tell');
  await panel.getByRole('button', { name: said(expected.test.runFrom, { step: 'tell' }) }).click();
  await expect(panel.getByText(expected.test.simulated).first()).toBeVisible();
  await expect(panel.getByText(new RegExp(`^${expected.test.failed}`))).toBeVisible();
  expect(await violationsOn(page, WCAG)).toEqual([]);
});

test(`${plan.id} — two cases saved and run together, one taking another way after an edit (S-130)`, async ({
  page,
}) => {
  const steps = ['  first:', '    action: notify', '    message: begin', BATCHES].join('\n');
  const workflow = await createWorkflow(suite.user(), notices('Two cases', steps));
  await openEditor(page, workflow.id);
  await asList(page);
  const panel = await testPanel(page);

  /** The test run as it is set up, then saved as the case [name] expecting its way. */
  const saveCase = async (name: string): Promise<void> => {
    await panel.getByRole('button', { name: expected.test.run }).click();
    await expect(panel.getByRole('list', { name: expected.test.path })).toBeVisible();
    await panel.getByLabel(expected.cases.name).fill(name);
    await panel.getByLabel(expected.cases.expect).check();
    await panel.getByRole('button', { name: expected.cases.save }).click();
    await expect(
      panel.getByRole('list', { name: expected.cases.list }).getByText(name, { exact: true }),
    ).toBeVisible();
  };

  await panel.getByLabel(expected.test.addFailure).selectOption('first');
  await saveCase('fails at first');
  await panel.getByRole('button', { name: said(expected.test.unfail, { step: 'first' }) }).click();
  await saveCase('every batch');

  // One batch fewer: the whole way changes, the way that fails at the start does not.
  await textMode(page);
  await page.locator('.monaco-editor').first().click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('End');
  for (let index = 0; index < ', screens]'.length; index += 1) {
    await page.keyboard.press('Backspace');
  }
  await page.keyboard.type(']');

  const tested = await testPanel(page);
  await tested.getByRole('button', { name: expected.cases.runAll }).click();
  const cases = tested.getByRole('list', { name: expected.cases.list });
  await expect(
    cases
      .getByRole('listitem')
      .filter({ hasText: 'fails at first' })
      .getByText(expected.cases.passed),
  ).toBeVisible();
  await expect(
    cases
      .getByRole('listitem')
      .filter({ hasText: 'every batch' })
      .getByText(new RegExp(`^${expected.cases.diverged}`)),
  ).toBeVisible();
  expect(await violationsOn(page, WCAG)).toEqual([]);
});

test(`${plan.id} — a draft recovered after the tab closed, and a loop with no ceiling corrected (S-131)`, async ({
  page,
  context,
}) => {
  const loop = [
    '  again:',
    '    action: repeat',
    '    until: { iteration: { greaterThan: 2 } }',
    '    steps:',
    "      work: { action: notify, message: 'turn {{ iteration }}' }",
  ].join('\n');
  const workflow = await createWorkflow(suite.user(), notices('A draft', loop));
  await openEditor(page, workflow.id);

  // The warning of good practice, with its correction — the text stays valid all the way.
  const problems = page.getByRole('region', { name: expected.problems.title });
  await expect(problems.getByText(said(expected.problems.loop, { step: 'again' }))).toBeVisible();
  await problems.getByRole('button', { name: expected.problems.fix }).click();
  await expect(page.getByRole('button', { name: expected.valid, exact: true })).toBeVisible();

  // Written, not saved: the browser keeps it, and the next tab offers it back.
  await textMode(page);
  await page.locator('.monaco-editor').first().click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText('  later: { action: notify, message: kept }');
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          Object.keys(globalThis.localStorage).some((key) => key.startsWith('workflowDraft:')),
        ),
      { timeout: 15_000 },
    )
    .toBe(true);
  await page.close();

  const again = await context.newPage();
  await openEditor(again, workflow.id, true);
  await expect(again.getByText(new RegExp(`^${expected.draft.found}`))).toBeVisible();
  await again.getByRole('button', { name: expected.draft.recover, exact: true }).click();
  await asList(again);
  await expect(again.locator('[data-step="later"]')).toBeVisible();
  await again.getByRole('button', { name: expected.save, exact: true }).click();
  await expect(again.getByText(said(expected.saved, { version: 2 }))).toBeVisible();
  const text = await versionText(suite.user(), workflow.id, 2);
  expect(text).toContain('maxIterations: 10');
  expect(text).toContain('message: kept');
});

test(`${plan.id} — a run from the editor followed live, where it fails most, the estimate and the permissions (S-132)`, async ({
  page,
}) => {
  const workflow = await activeWorkflow(
    suite.user(),
    notices(
      'Run from the editor',
      [BATCHES, '  done:', '    action: notify', "    message: 'done {{ inputs.topic }}'"].join(
        '\n',
      ),
    ),
  );
  await ranTimes(workflow.id, 3);
  await openEditor(page, workflow.id);

  // Where it fails most, over the three runs: every step in the band of no failure.
  await page.getByRole('button', { name: expected.failures.toggle }).click();
  await expect(page.getByText(said(expected.failures.runs, { count: 3 }))).toBeVisible();
  await expect(page.locator('[data-node="done"] [data-band]')).toHaveAttribute('data-band', 'low');

  // Run: the form with the estimate, then the mode Run until the run ends.
  await page.getByRole('button', { name: expected.run.button, exact: true }).click();
  const form = page.getByRole('dialog', { name: said(expected.run.form, { name: workflow.name }) });
  await expect(form.getByRole('note')).toContainText(said(expected.estimate, { runs: 3 }));
  await form.getByLabel(expected.run.topic).fill('from the editor');
  await form.getByRole('button', { name: expected.run.confirm, exact: true }).click();
  const mode = page.getByRole('region', { name: expected.run.mode });
  await expect(mode).toBeVisible();
  await expect(mode.locator('[data-status="succeeded"]').first()).toBeVisible({ timeout: 30_000 });
  expect(await violationsOn(page, WCAG)).toEqual([]);
  await mode.getByRole('button', { name: expected.run.back }).click();
  await expect(mode).toHaveCount(0);
  expect((await runsOf(suite.user(), workflow.id)).length).toBe(4);

  // The permissions of a workflow with a session: the agent it gets, a click from its line.
  const session = await createWorkflow(
    suite.user(),
    notices(
      'With a session',
      [
        '  review:',
        '    action: session.start',
        `    workspace: '${suite.tree().base}'`,
        '    permissions: ask-human',
        "    prompt: 'Review {{ inputs.topic }}'",
      ].join('\n'),
    ),
  );
  await openEditor(page, session.id, true);
  await showTab(page, expected.tabs.permissions);
  const permissions = page.getByRole('region', { name: expected.permissions.title });
  await expect(permissions).toBeVisible();
  expect(await violationsOn(page, WCAG)).toEqual([]);
  await permissions
    .getByRole('button', {
      name: new RegExp(said(expected.permissions.session, { step: 'review' })),
    })
    .click();
  await expect(page.locator('.monaco-editor').first()).toBeVisible();
});

test(`${plan.id} — two versions compared, an activation reviewed with its drawing, the previous back, and the timeline of a run (S-133)`, async ({
  page,
}) => {
  const first = notices('Versions', BATCHES);
  const workflow: SavedWorkflow = await activeWorkflow(suite.user(), first);
  const second = await saveVersion(
    suite.user(),
    workflow.id,
    first.replace('[models, routes, screens]', '[models, routes]'),
    1,
  );
  expect(second.status).toBe(200);
  await openEditor(page, workflow.id);

  // Compare 1 and 2, in text and in drawing.
  await showTab(page, expected.tabs.history);
  const versions = page.getByRole('region', { name: expected.tabs.history });
  const compared = await compareVersions(page, versions, expected.history, [1, 2]);
  await expect(compared.locator('.monaco-diff-editor').first()).toBeVisible();
  await compared.getByRole('tab', { name: expected.history.drawing }).click();
  expect(await violationsOn(page, WCAG)).toEqual([]);
  await compared.getByRole('button', { name: expected.history.close }).click();

  // Activate 2: the review opens on the diff against 1, the drawing a tab away.
  await versions
    .locator('[data-version="2"]')
    .getByRole('button', { name: expected.history.activate })
    .click();
  const review = page.getByRole('dialog', {
    name: said(expected.activation.title, { name: workflow.name }),
  });
  await expect(review.locator('.monaco-diff-editor').first()).toBeVisible();
  await review.getByRole('tab', { name: expected.activation.drawing }).click();
  expect(await violationsOn(page, WCAG)).toEqual([]);
  await review
    .getByRole('button', { name: said(expected.activation.confirm, { version: 2 }) })
    .click();
  await expect.poll(() => activeVersion(suite.user(), workflow.id)).toBe(2);

  // Back to 1: its review first, and only the confirmation turns it on.
  await versions.getByRole('button', { name: said(expected.history.back, { version: 1 }) }).click();
  const back = page.getByRole('dialog', {
    name: said(expected.activation.title, { name: workflow.name }),
  });
  await expect(back).toBeVisible();
  expect(await activeVersion(suite.user(), workflow.id)).toBe(2);
  await back
    .getByRole('button', { name: said(expected.activation.confirm, { version: 1 }) })
    .click();
  await expect.poll(() => activeVersion(suite.user(), workflow.id)).toBe(1);

  // The timeline of a run with batches: the bar of the loop and one per batch of version 1, and the
  // table for a screen reader.
  const [runId] = await ranTimes(workflow.id, 1);
  await page.goto(`${environment.webUrl}/workflows/runs/${String(runId)}`);
  await page.getByRole('tab', { name: expected.gantt.tab }).click();
  const timeline = page.getByRole('tabpanel', { name: expected.gantt.tab });
  await expect(timeline.getByRole('img')).toHaveCount(4);
  await expect(timeline.getByRole('table', { name: expected.gantt.title })).toBeAttached();
  expect(await violationsOn(page, WCAG)).toEqual([]);
});
