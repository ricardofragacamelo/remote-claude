import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { conversationScroller, send } from '../fixtures/claude-panel';
import { folderWith, literally } from '../fixtures/explorer';
import { openSignedIn } from '../fixtures/auth';
import { sessionsOpened, workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import { openFromDraft, workbenchAddress } from '../fixtures/workbench';
import {
  activeWorkflow,
  readRun,
  runsOf,
  said,
  withNoWorkflows,
  workflowText,
} from '../fixtures/workflows';
import type { SavedWorkflow } from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 35 through the browser (B-26): workflows that answer the questions and the plans of a
 * session in place of the person — a fixed answer, a responder, a reviewer — and every way the
 * request comes back to the person.
 *
 * The session is the scripted agent's `plan-turn`: it asks which angle the README takes, then
 * proposes its plan, then writes the file and runs a command. The responders are scripted too, each
 * naming its recording in its prompt. Serial, and with no workflow before or after each test: a
 * workflow left on would answer the questions of the tests after it.
 */
test.describe.configure({ mode: 'serial' });

const answers = scenario('workflow-auto-answers');
const expected = answers.expect as {
  fixture: string;
  card: string;
  planCard: string;
  approvePlan: string;
  toolExpired: string;
  toolLine: string;
  option: string;
  other: string;
  submit: string;
  fixedName: string;
  responderName: string;
  reviewerName: string;
  handling: string;
  recommended: string;
  lowConfidence: string;
  conflict: string;
  conflictBadge: string;
  answeredBy: string;
  openRun: string;
  workflowsScreen: string;
};

const suite = workbenchSuite(answers.user);
const opened = sessionsOpened(suite.user);
withNoWorkflows(suite.user);

/** A folder of the test, a session opened in it — and the folder, for the workflows to watch. */
async function openedInAFolder(page: Page): Promise<string> {
  const folder = folderWith(suite.tree().gamma, { 'index.js': "console.log('tally');\n" });
  await suite.openTab(folder);
  await openSignedIn(page, answers.user, workbenchAddress(folder));
  opened(await openFromDraft(page));
  return folder;
}

/** The example [name], watching [folder], its responder replaying [fixture]. */
const example = (name: string, folder: string, fixture = ''): string =>
  workflowText(name, folder).replaceAll('__FIXTURE__', fixture);

/** A session opened in a folder of the test, and the [examples] turned on, watching it. */
async function answeredBy<T extends readonly (readonly [name: string, fixture?: string])[]>(
  page: Page,
  ...examples: T
): Promise<{ readonly [K in keyof T]: SavedWorkflow }> {
  const folder = await openedInAFolder(page);
  const saved: SavedWorkflow[] = [];
  for (const [name, fixture] of examples) {
    saved.push(await activeWorkflow(suite.user(), example(name, folder, fixture)));
  }
  return saved as unknown as { readonly [K in keyof T]: SavedWorkflow };
}

/** The start of an accessible name: an option is named by its label and then its description. */
const startingWith = (text: string): RegExp => new RegExp(`^${literally(text)}`);

const questionCard = (page: Page): Locator =>
  conversationScroller(page).getByRole('listitem', { name: expected.card });
const planCard = (page: Page): Locator =>
  conversationScroller(page).getByRole('listitem', { name: expected.planCard });

/** Asks the agent the recorded turn. */
async function prompt(page: Page): Promise<void> {
  await send(page, `plan the README [fixture:${expected.fixture}]`);
}

test(`${answers.id} — a fixed answer answers with no card, and the line names the workflow (S-114, S-119)`, async ({
  page,
}) => {
  await answeredBy(page, ['answer-fixed']);

  await prompt(page);

  // The plan comes to the person — and before it, the question never did.
  await expect(planCard(page)).toBeVisible();
  await expect(questionCard(page)).toHaveCount(0);
  await planCard(page).getByRole('button', { name: expected.approvePlan }).click();

  // The turn goes on: the question's line names the workflow that answered it, and its run.
  const line = conversationScroller(page)
    .getByText(new RegExp(literally(said(expected.answeredBy, { workflow: expected.fixedName }))))
    .first();
  await expect(line).toBeVisible();

  // S-119: the change after the plan was the person's to allow, as it always was — no workflow
  // touched it; the stack's short deadline refused it, which only a request put to a person does.
  const tool = conversationScroller(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: startingWith(expected.toolLine) }) });
  await expect(tool).toContainText(expected.toolExpired);
  await expect(tool).not.toContainText(said(expected.answeredBy, { workflow: expected.fixedName }));
});

test(`${answers.id} — a responder not sure enough hands the question back, its choice chosen already (S-115, S-120)`, async ({
  page,
}) => {
  await answeredBy(page, ['answer-responder', 'responder-low-turn']);

  await prompt(page);

  const card = questionCard(page);
  const advice = card.getByRole('region', { name: expected.recommended });
  await expect(advice).toBeVisible();
  await expect(advice).toContainText(expected.lowConfidence);
  await expect(card.getByRole('radio', { name: startingWith(expected.other) })).toBeChecked();
  expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);

  // One click answers with what the workflow recommended.
  await card.getByRole('button', { name: expected.submit }).click();
  await expect(questionCard(page)).toHaveCount(0);
  await expect(planCard(page)).toBeVisible();
});

test(`${answers.id} — a reviewer refuses the plan with its reason, and the person never sees it (S-116)`, async ({
  page,
}) => {
  const [, reviewer] = await answeredBy(
    page,
    ['answer-fixed'],
    ['plan-reviewer', 'reviewer-reject-turn'],
  );

  await prompt(page);

  await expect
    .poll(async () => (await runsOf(suite.user(), reviewer.id)).map((run) => run.status))
    .toEqual(['succeeded']);
  await expect(planCard(page)).toHaveCount(0);
  await expect(
    conversationScroller(page).getByText(
      new RegExp(literally(said(expected.answeredBy, { workflow: expected.reviewerName }))),
    ),
  ).toBeVisible();
});

test(`${answers.id} — the person answers first, and the workflow's step ends skipped (S-117)`, async ({
  page,
}) => {
  // The responder's turn is held: it would answer only when interrupted.
  const [responder] = await answeredBy(page, ['answer-responder', 'responder-turn] [hold']);

  await prompt(page);

  const card = questionCard(page);
  await expect(card.getByRole('status')).toContainText(
    said(expected.handling, { workflow: expected.responderName }),
  );
  await card.getByRole('radio', { name: startingWith(expected.option) }).click();
  await card.getByRole('button', { name: expected.submit }).click();

  await expect
    .poll(async () => {
      const [run] = await runsOf(suite.user(), responder.id);
      return run === undefined ? null : (await readRun(suite.user(), run.id)).steps[0]?.status;
    })
    .toBe('skipped');
});

test(`${answers.id} — two workflows that want the same question: it comes to the person, and both are marked (S-118)`, async ({
  page,
}) => {
  await answeredBy(page, ['answer-fixed'], ['answer-responder', 'responder-turn']);

  await prompt(page);

  const card = questionCard(page);
  await expect(card).toBeVisible();
  await expect(card).toContainText(expected.fixedName);
  await expect(card).toContainText(expected.responderName);

  await page.goto(expected.workflowsScreen);
  await expect(
    page.getByText(said(expected.conflictBadge, { workflows: expected.responderName })),
  ).toBeVisible();
  await expect(
    page.getByText(said(expected.conflictBadge, { workflows: expected.fixedName })),
  ).toBeVisible();
});
