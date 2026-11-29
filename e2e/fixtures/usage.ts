import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { callApi } from './api';
import { submitCredentials } from './auth';
import type { AuthenticatedUser } from './auth';
import { environment } from './environment';
import { closeSession, connected, prompt, startSession } from './live-session';
import { withDatabase } from './retention';
import type { E2eSocket } from './ws';
import type { ScenarioUser } from '../scenarios';

/**
 * The usage screen and the budgets, from the outside — plan 16, F4.
 *
 * Every turn here is a scripted one: the replay's `result`s carry the recorded running totals of
 * `modelUsage`, so the cost of a turn is the backend's own difference between two recordings. The
 * only rows written by hand are the ones no door of the product writes — a turn ended at an instant
 * of the test's choosing ({@link plantTurn}).
 */

/** What the usage screen keeps in its address — the router reads a JSON-looking value as JSON. */
export type UsageAddress = Readonly<Record<string, string | boolean>>;

/** `/usage` — or one of its details — with `search` in the address, as a link would carry it. */
export function usageAddress(search: UsageAddress = {}, path = '/usage'): string {
  const query = Object.entries(search)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');

  return query === '' ? path : `${path}?${query}`;
}

/** The heading of the usage screen — there once the screen is drawn. */
export function usageHeading(page: Page): Locator {
  return page.getByRole('heading', { name: 'Usage and cost', level: 1 });
}

/**
 * Opens the usage screen signed out at `address`, signs in from the screen's own button and waits
 * for the screen — the address is the one a person was sent, and survives the round trip.
 */
export async function openUsageSignedIn(
  page: Page,
  user: ScenarioUser,
  address: string,
): Promise<void> {
  await page.goto(`${environment.webUrl}${address}`);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`${environment.keycloakUrl}/**`);
  await submitCredentials(page, user);
  await expect(usageHeading(page)).toBeVisible();
}

/** Moves a page already signed in to `address` of the usage screen, and waits for it. */
export async function gotoUsage(page: Page, address: string): Promise<void> {
  await page.goto(`${environment.webUrl}${address}`);
  await expect(usageHeading(page)).toBeVisible();
}

/** The card of one period — `Today`, `Last 7 days`, `This month`. */
export function usageCard(page: Page, title: string): Locator {
  return page
    .getByRole('list', { name: 'Summary' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
}

/** The detail beside the screen, on a wide one. */
export function usageDetail(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Detail' });
}

/** The turns the detail lists, newest first. */
export function detailTurns(page: Page): Locator {
  return usageDetail(page).getByRole('list', { name: 'Turns', exact: true }).locator(':scope > li');
}

/** The rows of a breakdown table — `Usage per folder`, `Usage per session`… — header left out. */
export function breakdownRows(page: Page, caption: string): Locator {
  return page.getByRole('table', { name: caption }).locator('tbody > tr');
}

/** The bars of the chart, one button per bucket. */
export function chartBars(page: Page): Locator {
  return page.getByRole('group', { name: 'Use by model, one bar per period' }).getByRole('button');
}

/**
 * Dollars as the screen writes them in English (plan 16, D-01): two places from a dollar up, up to
 * four below it, "< $0.01" for a real spend below a cent.
 */
export function dollars(value: number): string {
  if (value > 0 && value < 0.01) {
    return '< $0.01';
  }

  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: value > 0 && value < 1 ? 4 : 2,
  }).format(value);
}

/** What a session of {@link scriptedSession} left: its id, and the cost each turn was told. */
export interface ScriptedSession {
  readonly sessionId: string;
  readonly costs: readonly string[];
}

/** How many `turn.completed` this socket has seen of a session. */
function completedTurns(socket: E2eSocket, sessionId: string): number {
  return socket.frames.filter(
    (frame) => frame.type === 'turn.completed' && frame.sessionId === sessionId,
  ).length;
}

/**
 * A session of `user` in `folder`, opened by a socket of the suite, that runs one scripted turn per
 * fixture, in order, and ends — the turns a person would have sent, recorded by the product the same
 * way, for a spec whose subject is what the screen makes of them.
 */
export async function scriptedSession(
  user: AuthenticatedUser,
  folder: string,
  fixtures: readonly string[],
): Promise<ScriptedSession> {
  const socket = await connected(user);
  const sessionId = await startSession(socket, folder);
  const costs: string[] = [];

  for (const [index, fixture] of fixtures.entries()) {
    prompt(socket, sessionId, fixture);
    await socket.waitFor(() => completedTurns(socket, sessionId) > index, 60_000);
    const completed = socket.frames.filter(
      (frame) => frame.type === 'turn.completed' && frame.sessionId === sessionId,
    )[index];
    costs.push(String((completed?.payload as { costUsd?: unknown }).costUsd));
  }

  await closeSession(socket, sessionId);
  return { sessionId, costs };
}

/** One model of a planted turn. */
export interface PlantedModel {
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: string;
}

/** A turn planted in the store of usage, ended at `completedAt`. */
export interface PlantedTurn {
  readonly userId: string;
  readonly folder: string;
  readonly completedAt: string;
  readonly models: readonly PlantedModel[];
}

/**
 * Plants one turn of usage, ended at an instant of the test's choosing — the setup of a spec about
 * days, never its subject: no door of the product writes a turn that ended at 23:30 two days ago,
 * because every writer stamps the present.
 *
 * @returns the session the turn is filed under
 */
export async function plantTurn(turn: PlantedTurn): Promise<string> {
  const sessionId = `e2e-planted-${randomUUID()}`;
  const turnId = `${sessionId}-turn`;
  const cost = turn.models.reduce((sum, model) => sum + Number(model.costUsd), 0).toFixed(9);

  await withDatabase(environment.databaseUrl, async (pool) => {
    await pool.query(
      `INSERT INTO "usage_turns" ("turn_id", "user_id", "session_id", "engine", "conversation_id",
         "workspace_path", "completed_at", "duration_ms", "outcome", "cost_usd", "cost_basis")
       VALUES ($1, $2, $3, 'claude', $4, $5, $6, 1000, 'completed', $7, 'exact')`,
      [turnId, turn.userId, sessionId, randomUUID(), turn.folder, turn.completedAt, cost],
    );
    for (const model of turn.models) {
      await pool.query(
        `INSERT INTO "usage_turn_models" ("turn_id", "model", "tokens_input", "tokens_output",
           "cost_usd", "price_basis")
         VALUES ($1, $2, $3, $4, $5, 'list')`,
        [turnId, model.model, model.inputTokens, model.outputTokens, model.costUsd],
      );
    }
  });

  return sessionId;
}

/**
 * Forgets the zone of `userId`, so the next visit to the screen is a first one — the visit that
 * records the browser's zone (plan 16, D-05). No door of the product unsets a zone once recorded.
 */
export async function forgetUsageZone(userId: string): Promise<void> {
  await withDatabase(environment.databaseUrl, (pool) =>
    pool.query(`DELETE FROM "usage_settings" WHERE "user_id" = $1`, [userId]),
  );
}

/** A budget, as `GET /usage/budgets` lists it. */
interface ListedBudget {
  readonly id: string;
}

/** Deletes every live budget of `user` — through the door the screen uses. */
export async function deleteEveryBudget(user: AuthenticatedUser): Promise<void> {
  const response = await callApi(user, '/usage/budgets');
  expect(response.status).toBe(200);
  const { budgets } = (await response.json()) as { budgets: readonly ListedBudget[] };

  for (const budget of budgets) {
    const deleted = await callApi(user, `/usage/budgets/${encodeURIComponent(budget.id)}`, {
      method: 'DELETE',
    });
    expect([200, 204, 404]).toContain(deleted.status);
  }
}

/**
 * Starts and ends every test with no budget of `user`: a blocking one left behind by a test that
 * failed half way would refuse the prompts of every spec after it.
 *
 * Registers its own hooks, so it is called at the top level of a spec.
 */
export function withoutBudgets(user: () => AuthenticatedUser): void {
  test.beforeEach(async () => {
    await deleteEveryBudget(user());
  });
  test.afterEach(async () => {
    await deleteEveryBudget(user());
  });
}

/**
 * Presses `key` until `target` has the focus — how a person walks a page with the keyboard alone,
 * without the spec knowing how many stops lie on the way.
 */
export async function keyUntilFocused(page: Page, target: Locator, key = 'Tab'): Promise<void> {
  await expect(async () => {
    await page.keyboard.press(key);
    await expect(target).toBeFocused({ timeout: 200 });
  }).toPass({ intervals: [0], timeout: 30_000 });
}
