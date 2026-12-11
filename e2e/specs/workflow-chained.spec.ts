import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { WorkflowRun } from '@remote-claude/contracts';

import { openSignedIn } from '../fixtures/auth';
import { allowIn, chainedProject, commitsOf } from '../fixtures/chained-project';
import { emptyBoxBeforeEach, startingWith } from '../fixtures/decisions';
import { workbenchSuite } from '../fixtures/folder-tree';
import { revokingEveryRuleAfterEach, rulesOf } from '../fixtures/rules';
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
 * Plan 34 through the browser (B-38): the chained work — a model run batch after batch, a batch that
 * fails until a diagnosis and a guidance fix it, a repeat, a planner's list edited, the preflight, the
 * controls, a parked session, a batch taken over.
 *
 * The agent is the scripted one, replaying recordings of the real one (B-37). A model writes no tag
 * of its own, so the tags ride on what the person types: the label of a batch, the size of a batch,
 * the guidance of a remediation — and the verification prints the one of the diagnosis.
 */
test.describe.configure({ mode: 'serial' });

const chained = scenario('workflow-chained');
const expected = chained.expect as Record<string, string>;

/** A text the screen says, by its name in the scenario. */
function say(name: string): string {
  const text = expected[name];
  if (text === undefined) {
    throw new Error(`the scenario says nothing for ${name}`);
  }
  return text;
}

const suite = workbenchSuite(chained.user);

withNoWorkflows(suite.user);
revokingEveryRuleAfterEach(suite.user);

emptyBoxBeforeEach(suite.user);

/** A fresh project for one test, inside the workspace of the suite, open as a tab. */
async function projectFor(name: string, answer = '41'): Promise<string> {
  const folder = chainedProject(path.join(suite.tree().base, name), answer);
  await suite.openTab(folder);
  return folder;
}

/** The run of a page whose panel is open, by the address. */
function runOfPage(page: Page): string {
  const id = /\/workflows\/runs\/([^/?#]+)/.exec(page.url())?.[1];
  expect(id, 'the panel of a run is open').toBeDefined();
  return decodeURIComponent(String(id));
}

/** The run, once it is [status]. */
async function settled(runId: string, status: string): Promise<WorkflowRun> {
  await expect
    .poll(async () => (await readRun(suite.user(), runId)).status, { timeout: 60_000 })
    .toBe(status);
  return readRun(suite.user(), runId);
}

/** Runs the model titled [model] from its form, with [fill] filling the inputs of its own. */
async function runModel(
  page: Page,
  model: string,
  folder: string,
  fill: () => Promise<void>,
  verify = 'node check.mjs',
): Promise<string> {
  await visit(page, '/workflows/run');
  await expect(page.getByRole('heading', { level: 1, name: say('templatesScreen') })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${model}`) }).click();
  await page.getByRole('combobox', { name: say('folder') }).selectOption(folder);
  await fill();
  await page.getByLabel(say('verify')).fill(verify);
  await page.getByLabel(say('budget')).fill('50');
  await page.getByRole('button', { name: say('run'), exact: true }).click();
  await page.waitForURL(/\/workflows\/runs\/[^/]+$/);
  return runOfPage(page);
}

/** The rules a run of [folder] needs to verify and to write, granted as a person does. */
async function allowWork(folder: string): Promise<void> {
  await allowIn(suite.user(), folder, 'shell(node check.mjs)');
  await allowIn(suite.user(), folder, 'file.write(**)');
}

/** Opens [address] in [page]: signing in when the page has not been anywhere yet. */
async function visit(page: Page, address: string): Promise<void> {
  if (page.url() === 'about:blank') {
    await openSignedIn(page, chained.user, address);
    return;
  }
  await page.goto(address);
}

/** The run, once [condition] holds of it. */
async function until(
  runId: string,
  condition: (run: WorkflowRun) => boolean,
  what: string,
): Promise<WorkflowRun> {
  await expect
    .poll(async () => condition(await readRun(suite.user(), runId)), {
      message: what,
      timeout: 60_000,
    })
    .toBe(true);
  return readRun(suite.user(), runId);
}

/** Runs the example [name] in [folder] by the API, and opens its panel: the run. */
async function runExample(page: Page, name: string, folder: string): Promise<string> {
  const workflow = await activeWorkflow(suite.user(), workflowText(name, folder));
  const runId = await startRun(suite.user(), workflow.id);
  await visit(page, `/workflows/runs/${encodeURIComponent(runId)}`);
  return runId;
}

/** Whether [run] waits for a person's decision. */
function waitsForDecision(run: WorkflowRun): boolean {
  return run.steps.some((entry) => entry.status === 'waiting' && entry.waitingFor === 'decision');
}

/** Whether batch [item] of [run] is resting, its safe point. */
function resting(run: WorkflowRun, item: number): boolean {
  return run.position?.step === 'rest' && run.position.item === item;
}

/** How many sessions the step [step] of batch [index] opened. */
function sessionsOf(run: WorkflowRun, step: string, index: number): number {
  return run.steps.filter((entry) => entry.step === step && entry.item?.index === index).length;
}

/** The card of the one decision waiting whose title holds [text], in the box. */
async function decisionHolding(page: Page, text: string) {
  await visit(page, '/decisions');
  const card = page.getByRole('article').filter({ hasText: text });
  await expect(card).toHaveCount(1, { timeout: 60_000 });
  return card;
}

/** Runs "Implement in batches" in [folder] with [labels], verified by [verify]: the run. */
function runBatches(
  page: Page,
  folder: string,
  labels: readonly string[],
  verify = 'node check.mjs',
): Promise<string> {
  return runModel(
    page,
    say('batchesModel'),
    folder,
    async () => {
      await page.getByLabel(say('spec')).fill('spec.md');
      await batches(page, labels);
    },
    verify,
  );
}

/** Runs "Implement in batches" in [folder], batch 2 failing until a fix writes 42; the run. */
async function failingSecondBatch(page: Page, folder: string): Promise<string> {
  const runId = await runBatches(page, folder, [
    'models [fixture:handoff-turn]',
    'routes [fixture:handoff-partial-turn]',
  ]);
  await settled(runId, 'failed');
  return runId;
}

/** Adds [labels] to the list of batches of the form. */
async function batches(page: Page, labels: readonly string[]): Promise<void> {
  const add = page.getByPlaceholder(say('batches'));
  for (const label of labels) {
    await add.fill(label);
    await add.press('Enter');
  }
}

test.describe('the chained work through the web — plan 34, B-38', () => {
  test('UC-01: a model runs three batches to its report, one commit each — S-213', async ({
    page,
  }) => {
    const folder = await projectFor('uc01', '42');
    await allowIn(suite.user(), folder, 'shell(node check.mjs)');
    await allowIn(suite.user(), folder, 'file.write(**)');

    const runId = await runBatches(page, folder, [
      'models [fixture:handoff-turn]',
      'routes [fixture:handoff-partial-turn]',
      'screens [fixture:handoff-done-turn]',
    ]);
    const run = await settled(runId, 'succeeded');

    expect(run.items?.map((item) => item.status)).toEqual(['done', 'done', 'done']);
    await expect(page.getByRole('region', { name: say('report') })).toBeVisible();
    await expect(page.getByText(say('done'), { exact: true })).toBeVisible();
    expect(commitsOf(folder).slice(0, 3)).toEqual([
      'screens [fixture:handoff-done-turn]',
      'routes [fixture:handoff-partial-turn]',
      'models [fixture:handoff-turn]',
    ]);
  });
  test('a batch failing three times is diagnosed, escalated, and passes with the guidance from the box — S-214', async ({
    page,
  }) => {
    const folder = await projectFor('fails');
    await allowWork(folder);

    const runId = await failingSecondBatch(page, folder);
    const failed = await readRun(suite.user(), runId);
    expect(failed.steps.some((entry) => entry.step === 'diagnose')).toBe(true);
    expect(sessionsOf(failed, 'fix', 1)).toBe(3);

    const card = await decisionHolding(page, say('escalated'));
    await card.getByRole('radio', { name: startingWith(say('retryWithGuidance')) }).check();
    await card
      .getByLabel(say('text'))
      .fill('[fixtures:fix-turn,fix-turn] write 42 in answer.txt, nothing else');
    await card.getByRole('button', { name: say('answer'), exact: true }).click();

    const run = await settled(runId, 'succeeded');
    expect(run.items?.map((item) => item.status)).toEqual(['done', 'done']);
    expect(fs.readFileSync(path.join(folder, 'answer.txt'), 'utf8').trim()).toBe('42');
    expect(run.remediations.at(-1)).toMatchObject({ action: 'retryWithGuidance' });
  });

  test('UC-02: until done, the notes leave less each time until nothing is left — S-215', async ({
    page,
  }) => {
    const folder = await projectFor('until', '42');
    await allowWork(folder);

    const runId = await runModel(page, say('untilDoneModel'), folder, async () => {
      await page.getByLabel(say('spec')).fill('spec.md');
      await page
        .getByLabel(say('size'))
        .fill('one part [fixtures*:handoff-turn,handoff-partial-turn,handoff-done-turn]');
    });
    const run = await settled(runId, 'succeeded');

    expect(run.items?.map((item) => item.handoff?.remaining)).toEqual([
      ['routes', 'screens'],
      ['screens'],
      [],
    ]);
  });

  test('UC-03: the batches a planner proposed, cut and renamed in the box, run as edited — S-216', async ({
    page,
  }) => {
    const folder = await projectFor('planned', '42');
    await allowWork(folder);

    const runId = await runModel(page, say('workItemModel'), folder, async () => {
      await page
        .getByLabel(say('item'))
        .fill('[fixture:planner-turn] Add a CLI with three commands: init, add and list.');
    });
    await until(runId, waitsForDecision, 'the list waits for a person');

    const card = await decisionHolding(page, say('approveBatches'));
    await card.getByRole('button', { name: said(say('remove'), { number: 3 }) }).click();
    await card
      .getByRole('textbox', { name: said(say('rename'), { number: 1 }), exact: true })
      .fill('init [fixture:handoff-turn]');
    await card
      .getByRole('textbox', { name: said(say('rename'), { number: 2 }), exact: true })
      .fill('add [fixture:handoff-done-turn]');
    await card.getByRole('radio', { name: say('approveList') }).check();
    await card.getByRole('button', { name: say('answer'), exact: true }).click();

    const run = await settled(runId, 'succeeded');
    expect(run.items?.map((item) => item.label)).toEqual([
      'init [fixture:handoff-turn]',
      'add [fixture:handoff-done-turn]',
    ]);
  });

  test('the preflight asks once — a command with no rule, a folder not clean —, and the rule of the run goes with it — S-217', async ({
    page,
  }) => {
    const folder = await projectFor('preflight', '42');
    await allowIn(suite.user(), folder, 'file.write(**)');
    fs.writeFileSync(path.join(folder, 'notes.txt'), 'not committed\n');

    const runId = await runBatches(page, folder, ['models [fixture:handoff-turn]'], 'npm test');
    await until(runId, waitsForDecision, 'the preflight asks');

    // One decision, a question for each finding: every recommendation taken, as one answer.
    const card = await decisionHolding(page, say('preflight'));
    const recommended = card.getByRole('radio', { name: new RegExp(`${say('recommended')}$`) });
    await expect(recommended).toHaveCount(2);
    for (const radio of await recommended.all()) {
      await radio.check();
    }
    await card.getByRole('button', { name: say('answer'), exact: true }).click();

    await settled(runId, 'succeeded');
    const rules = await rulesOf(suite.user());
    expect(rules.filter((rule) => rule.pattern.includes('npm test'))).toEqual([]);
  });

  test('paused, resumed, stopped and continued, no batch done runs again — S-218', async ({
    page,
  }) => {
    const folder = await projectFor('controls', '42');
    await allowWork(folder);
    const runId = await runExample(page, 'batches-with-rest', folder);

    await until(runId, (run) => resting(run, 0), 'the first batch rests');
    await page.getByRole('button', { name: say('pause'), exact: true }).click();
    await settled(runId, 'paused');
    await page.getByRole('button', { name: say('resume'), exact: true }).click();

    await until(runId, (run) => resting(run, 1), 'the second batch rests');
    await page.getByRole('button', { name: say('stop'), exact: true }).click();
    await settled(runId, 'stopped');
    const stopped = await readRun(suite.user(), runId);
    expect(stopped.items?.slice(0, 2).map((item) => item.status)).toEqual(['done', 'done']);
    expect(sessionsOf(stopped, 'implement', 2)).toBe(0);
    await page.getByRole('button', { name: say('continue'), exact: true }).click();

    const run = await settled(runId, 'succeeded');
    expect([0, 1, 2].map((index) => sessionsOf(run, 'implement', index))).toEqual([1, 1, 1]);
  });

  test('a session parked past its holdFor is reopened by the answer in the box — S-219', async ({
    page,
  }) => {
    const folder = await projectFor('parked', '42');
    await allowWork(folder);
    const runId = await runExample(page, 'parked-batch', folder);
    await until(runId, waitsForDecision, 'the session parks');

    const card = await decisionHolding(page, say('parked'));
    await card.getByRole('radio', { name: startingWith(say('usage')) }).check();
    await card.getByRole('button', { name: say('answer'), exact: true }).click();

    // The conversation reopens with the answer, and the batch finishes in it.
    const run = await settled(runId, 'succeeded');
    expect(run.steps.map((entry) => [entry.step, entry.status])).toEqual([['work', 'succeeded']]);
  });

  test('a batch taken over, written by hand and handed back: verified, and the run goes on — S-220', async ({
    page,
  }) => {
    const folder = await projectFor('takeover');
    await allowWork(folder);
    const runId = await failingSecondBatch(page, folder);

    await visit(page, `/workflows/runs/${encodeURIComponent(runId)}`);
    const batch = page.locator('[data-batch="1"]');
    await batch.locator('[data-batch-header]').click();
    const controls = batch.getByRole('group', { name: say('batchControls') });
    await controls.getByRole('button', { name: say('takeover'), exact: true }).click();
    await settled(runId, 'paused');

    fs.writeFileSync(path.join(folder, 'answer.txt'), '42\n');
    await controls.getByRole('button', { name: say('handback'), exact: true }).click();

    const run = await settled(runId, 'succeeded');
    expect(run.items?.map((item) => item.status)).toEqual(['done', 'done']);
  });
});
