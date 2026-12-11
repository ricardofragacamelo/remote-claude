import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import type { AuthenticatedUser } from './auth';
import { environment } from './environment';
import { literally } from './explorer';
import { withDatabase } from './retention';

/**
 * The decisions of plan 31's suite (B-20, D-21, D-35): opened through the door the workflow of plan 32
 * will come in by — `OpenDecisionUseCase`, served by the scripted entry point at `/e2e/decisions` —
 * so each one is drawn by the domain's rules and announced live, as a real one will be.
 */

/** Where the scripted backend opens a decision — never part of the product's own entry point. */
const DOOR = '/e2e/decisions';

/** What a test says of the decision it opens; everything else is the one question below. */
export interface DecisionOptions {
  readonly title?: string;
  /** From now; with `onDeadline: 'recommended'`, the deadline job answers it. */
  readonly deadlineInMs?: number;
}

/** The one question every decision of the suite asks, and the option recommended. */
export interface DecisionWording {
  readonly question: string;
  readonly recommended: string;
  readonly other: string;
  readonly why: string;
}

/**
 * Opens one decision for `user`: one question, two options, the first recommended — what "accept
 * every recommendation" can answer.
 *
 * @returns the title it was opened with, unique to this call
 */
export async function openDecision(
  user: AuthenticatedUser,
  wording: DecisionWording,
  options: DecisionOptions = {},
): Promise<string> {
  const key = randomUUID();
  const title = options.title ?? `Release ${key.slice(0, 8)}`;
  const deadline =
    options.deadlineInMs === undefined
      ? null
      : new Date(Date.now() + options.deadlineInMs).toISOString();

  const response = await fetch(`${environment.backendUrl}${DOOR}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      userId: user.userId,
      idempotencyKey: `e2e-${key}`,
      title,
      context: null,
      questions: [
        {
          id: 'q1',
          prompt: wording.question,
          kind: 'single',
          options: [option('ship', wording.recommended), option('hold', wording.other)],
          allowOther: false,
          recommendation: { option: 'ship', why: wording.why, confidence: 'high' },
        },
      ],
      evidence: [],
      blocks: 'run',
      deadline,
      onDeadline: deadline === null ? null : 'recommended',
    }),
  });
  expect(response.status, await response.clone().text()).toBe(201);

  return title;
}

function option(id: string, label: string): Record<string, unknown> {
  return { id, label, description: null, consequence: null, needsText: false, prefill: null };
}

/**
 * Removes every decision of `userId` — the box starts empty for each test. No door of the product
 * deletes a decision: the retention does, thirty days after it closed.
 */
export async function forgetDecisions(userId: string): Promise<void> {
  await withDatabase(environment.databaseUrl, (pool) =>
    pool.query(`DELETE FROM "decisions" WHERE "user_id" = $1`, [userId]),
  );
}

/** The box of `user` emptied before each test of the spec — called at its top level. */
export function emptyBoxBeforeEach(user: () => AuthenticatedUser): void {
  test.beforeEach(async () => {
    await forgetDecisions(user().userId);
  });
}

/** The card of the decision titled `title`, wherever on the screen it is. */
export function decisionCard(page: Page, title: string): Locator {
  return page.getByRole('article', { name: title, exact: true });
}

/** The decisions answered recently, unfolded. */
export async function recentOnes(page: Page): Promise<void> {
  const summary = page.getByText(/^Answered recently/);
  await expect(summary).toBeVisible();
  const details = summary.locator('xpath=..');
  if ((await details.getAttribute('open')) === null) {
    await summary.click();
  }
}

/** The start of an accessible name: an option is named by its label and then the rest. */
export const startingWith = (text: string): RegExp => new RegExp(`^${literally(text)}`);
