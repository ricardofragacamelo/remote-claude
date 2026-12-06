import { expect, test } from '@playwright/test';
import type { Browser, Locator, Page } from '@playwright/test';

import { openSignedIn } from '../fixtures/auth';
import {
  allowOnce,
  cardFor,
  panelOf,
  send,
  switchedTo,
  turnSummaries,
} from '../fixtures/claude-panel';
import {
  decisionCard,
  forgetDecisions,
  openDecision,
  recentOnes,
  startingWith,
} from '../fixtures/decisions';
import type { DecisionWording } from '../fixtures/decisions';
import { folderWith } from '../fixtures/explorer';
import { sessionsOpened, workbenchSuite } from '../fixtures/folder-tree';
import { violationsOn } from '../fixtures/page-checks';
import { sessionInTab } from '../fixtures/workbench';
import { scenario } from '../scenarios';

/**
 * Plan 31 through the browser (B-20): the decision box — everything that waits for the person, from
 * every session, in one place.
 *
 * The decisions a piece of work opens come in by the door the workflow of plan 32 will use
 * (`OpenDecisionUseCase`, behind the scripted entry point's `/e2e/decisions` — D-21, D-35), each with
 * one question whose first option is recommended. The question and the plan of a live session come
 * from the scripted SDK's recordings, projected into the box as they are asked: the box is never the
 * session's screen, and it answers them all the same (D-02, D-26).
 *
 * Serial, and the box emptied before each test: "every recommendation" answers every decision of
 * the person, and a count is only right when the box holds the test's own.
 */
test.describe.configure({ mode: 'serial' });

const inbox = scenario('decision-inbox');
const expected = inbox.expect as {
  screen: string;
  question: string;
  recommended: string;
  other: string;
  why: string;
  answer: string;
  answeredByYou: string;
  byDeadline: string;
  trail: string;
  batchAction: string;
  batchConfirm: string;
  answered: string;
  questionSource: string;
  planSource: string;
  questionFixture: string;
  planFixture: string;
  planQuestion: string;
  planMode: string;
  goOn: string;
  planAsksAfter: string[];
  sections: string[];
  formatTab: string;
  format: string;
  otherOption: string;
  otherText: string;
  submit: string;
  tags: string[];
};

const wording: DecisionWording = {
  question: expected.question,
  recommended: expected.recommended,
  other: expected.other,
  why: expected.why,
};

const suite = workbenchSuite(inbox.user);
const opened = sessionsOpened(suite.user);

test.beforeEach(async () => {
  await forgetDecisions(suite.user().userId);
});

/** The box, signed in, its title on screen. */
async function theBox(page: Page): Promise<void> {
  await openSignedIn(page, inbox.user, '/decisions');
  await expect(page.getByRole('heading', { level: 1, name: expected.screen })).toBeVisible();
}

/** A second browser of the same person, closed after `use`. */
async function anotherBrowser(browser: Browser, use: (page: Page) => Promise<void>): Promise<void> {
  const context = await browser.newContext();
  try {
    await use(await context.newPage());
  } finally {
    await context.close();
  }
}

/** The waiting card of `title` answered with its recommended option, by the mouse. */
async function answeredByTheRecommendation(card: Locator): Promise<void> {
  await card.getByRole('radio', { name: startingWith(expected.recommended) }).check();
  await card.getByRole('button', { name: expected.answer, exact: true }).click();
}

/** What a closed card says of how it ended — once the recent ones are unfolded. */
async function endedAs(page: Page, title: string, text: string): Promise<void> {
  await recentOnes(page);
  await expect(decisionCard(page, title).getByRole('status')).toContainText(text);
}

/**
 * The box open in another browser, then `prompt` sent in the session of `page`; `answer` is what
 * happens next, with the box at hand. The request leaves the box once it is settled.
 */
async function askedWithTheBoxOpen(
  page: Page,
  browser: Browser,
  prompt: string,
  answer: (box: Page) => Promise<Locator>,
): Promise<void> {
  await anotherBrowser(browser, async (box) => {
    await theBox(box);
    await send(page, prompt);
    const projected = await answer(box);
    // Settled, the request leaves the box: nothing of it waits any more.
    await expect(projected).toHaveCount(0);
  });
}

/** A session opened in a folder of the test, in its own tab. */
async function aSession(page: Page): Promise<void> {
  const folder = folderWith(suite.tree().gamma, { 'notes.md': 'A project with no README yet.\n' });
  await suite.openTab(folder);
  opened(await sessionInTab(page, inbox.user, folder));
}

test(`${inbox.id} — a decision answered by its recommendation leaves the box and is in the trail (S-89)`, async ({
  page,
}) => {
  const title = await openDecision(suite.user(), wording);
  await theBox(page);

  const card = decisionCard(page, title);
  await expect(card.getByText(expected.question)).toBeVisible();
  await expect(card.getByText(expected.why, { exact: false })).toBeVisible();
  await answeredByTheRecommendation(card);

  await endedAs(page, title, expected.answeredByYou);
  await expect(decisionCard(page, title)).toHaveCount(1);

  await page.goto('/audit');
  await expect(page.getByRole('row').filter({ hasText: `${expected.trail}${title}.` })).toHaveCount(
    1,
  );
});

test(`${inbox.id} — the question of a session, asked while the box is open elsewhere, answered by the box (S-90)`, async ({
  page,
  browser,
}) => {
  await aSession(page);
  const ended = await turnSummaries(page).count();

  await askedWithTheBoxOpen(
    page,
    browser,
    `ask me first [fixture:${expected.questionFixture}]`,
    async (box) => {
      const projected = box.getByRole('article', { name: expected.questionSource });
      await expect(projected).toBeVisible();
      for (const section of expected.sections) {
        await projected.getByRole('checkbox', { name: startingWith(section) }).check();
      }
      await projected.getByRole('tab', { name: startingWith(expected.formatTab) }).click();
      // A single choice that is not the last goes on to the next question by itself.
      await projected.getByRole('radio', { name: startingWith(expected.format) }).click();
      await projected.getByRole('radio', { name: startingWith(expected.otherOption) }).check();
      await projected.getByRole('textbox', { name: expected.otherOption }).fill(expected.otherText);
      await projected.getByRole('button', { name: expected.submit }).click();
      return projected;
    },
  );

  // The agent had its answers: the turn goes on to its end, in the session's own screen.
  await expect(turnSummaries(page)).toHaveCount(ended + 1);
});

test(`${inbox.id} — the plan of a session, approved from the box (S-91)`, async ({
  page,
  browser,
}) => {
  await aSession(page);
  await switchedTo(page, expected.planMode);
  const ended = await turnSummaries(page).count();

  await askedWithTheBoxOpen(
    page,
    browser,
    `plan it [fixture:${expected.planFixture}]`,
    async (box) => {
      // What the agent asks first is a question of its own, answered in the session.
      const question = panelOf(page).getByRole('listitem', { name: "Claude Code's question" });
      await question.getByRole('radio', { name: startingWith(expected.planQuestion) }).check();
      await question.getByRole('button', { name: expected.submit }).click();

      // The plan: approved from the box, to go on asking before each edit.
      const projected = box.getByRole('article', { name: expected.planSource });
      await projected.getByRole('radio', { name: expected.goOn }).check();
      await projected.getByRole('button', { name: 'Approve the plan' }).click();
      return projected;
    },
  );

  // The mode it goes on in left with the approval (the chip of this other screen is not told —
  // no event carries a mode change): read-only would have refused the edits by itself, and instead
  // the agent asks for each one.
  for (const toolName of expected.planAsksAfter) {
    await allowOnce(cardFor(page, toolName)).click();
  }
  await expect(turnSummaries(page)).toHaveCount(ended + 1);
});

test(`${inbox.id} — one decision on two screens: answered on one, the other says so without a reload (S-92)`, async ({
  page,
  browser,
}) => {
  const title = await openDecision(suite.user(), wording);
  await theBox(page);

  await anotherBrowser(browser, async (other) => {
    await theBox(other);
    await expect(decisionCard(other, title)).toBeVisible();

    await answeredByTheRecommendation(decisionCard(page, title));

    await endedAs(other, title, expected.answeredByYou);
    await expect(
      decisionCard(other, title).getByRole('button', { name: expected.answer }),
    ).toHaveCount(0);
  });
});

test(`${inbox.id} — every recommendation at once, after a confirmation (S-93)`, async ({
  page,
}) => {
  const titles = [
    await openDecision(suite.user(), wording),
    await openDecision(suite.user(), wording),
    await openDecision(suite.user(), wording),
  ];
  await theBox(page);
  for (const title of titles) {
    await expect(decisionCard(page, title)).toBeVisible();
  }

  await page.getByRole('button', { name: startingWith(expected.batchAction) }).click();
  const confirm = page.getByRole('dialog');
  await confirm.getByRole('button', { name: expected.batchConfirm }).click();

  for (const title of titles) {
    await expect(page.getByText(`${title}${expected.answered}`)).toBeVisible();
  }
  await recentOnes(page);
  for (const title of titles) {
    await expect(decisionCard(page, title).getByRole('status')).toContainText(
      expected.answeredByYou,
    );
  }
});

test(`${inbox.id} — the box passes axe, and answers by keyboard alone (S-94)`, async ({ page }) => {
  const title = await openDecision(suite.user(), wording);
  await theBox(page);
  const card = decisionCard(page, title);
  await expect(card).toBeVisible();
  expect(await violationsOn(page, expected.tags), 'the box').toEqual([]);

  // Tab until an option of the card has the focus — no mouse on the way.
  const options = card.getByRole('radio');
  const focusedOption = async (): Promise<boolean> =>
    options.evaluateAll((radios) =>
      radios.some((radio) => radio === radio.ownerDocument.activeElement),
    );
  for (let presses = 0; presses < 60 && !(await focusedOption()); presses += 1) {
    await page.keyboard.press('Tab');
  }
  expect(await focusedOption(), 'an option of the card reached by Tab').toBe(true);

  // A digit chooses that option of the question (D-18); Enter answers the complete card.
  await page.keyboard.press('1');
  await expect(card.getByRole('radio', { name: startingWith(expected.recommended) })).toBeChecked();
  await page.keyboard.press('Enter');

  await endedAs(page, title, expected.answeredByYou);
  expect(await violationsOn(page, expected.tags), 'the box, answered').toEqual([]);
});

test(`${inbox.id} — a deadline passing with the screen open answers by the recommendation (S-97)`, async ({
  page,
}) => {
  // This stack's deadline job looks every five seconds (`RC_DECISION_TICK_MS`, D-37) — and only the
  // main backend's: the limits stack over the same database has it off, or its pass would announce
  // the answer on a bus this screen does not follow.
  const title = await openDecision(suite.user(), wording, { deadlineInMs: 5_000 });
  await theBox(page);
  await expect(decisionCard(page, title)).toBeVisible();

  await expect(
    decisionCard(page, title).getByRole('button', { name: expected.answer }),
  ).toHaveCount(0, { timeout: 30_000 });
  await endedAs(page, title, expected.byDeadline);
});
