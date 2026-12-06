import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';

import { callApi } from '../fixtures/api';
import { openTheRuleOf } from '../fixtures/audit';
import { openSignedIn, signIn } from '../fixtures/auth';
import { environment } from '../fixtures/environment';
import { scratchFolders } from '../fixtures/history';
import {
  closeSession,
  connected,
  prompt,
  startSession,
  workspaceFor,
} from '../fixtures/live-session';
import { answeredUntilTheTurnEnds } from '../fixtures/live-turns';
import { violationsOn } from '../fixtures/page-checks';
import { purge, withDatabase } from '../fixtures/retention';
import type { E2eSocket } from '../fixtures/ws';
import { scenario } from '../scenarios';

/**
 * The trail explained, through the doors a person uses — plan 14, F4 (B-35…B-38).
 *
 * Each case is a real turn of a live session on the scripted backend (the outcome fixtures B-01
 * recorded), read back on `/audit` as a person reads it: one row per invocation, its story in
 * sentences, the facts of the account between them, the conversation at the call, the export.
 */

const explained = scenario('audit-explained');
/** What the scenario expects to read on the screen. */
interface Expected {
  readonly stranger: { username: string; password: string };
  readonly failedCommand: string;
  readonly detail: string;
  readonly failed: string;
  readonly interrupted: string;
  readonly byYou: string;
  readonly exitCode: string;
  readonly failedStory: string;
  readonly help: string;
  readonly copied: string;
  readonly back: string;
  readonly openConversation: string;
  readonly openRule: string;
  readonly revokedStatus: string;
  readonly putBack: string;
  readonly exportOpen: string;
  readonly exportCsv: string;
  readonly csvHeader: string;
  readonly forbidden: string;
  readonly purgedTitle: string;
}
const expected = explained.expect as unknown as Expected;
const context = workspaceFor(explained.user);
const scratch = scratchFolders();

/** One scripted turn on a fresh session, every question allowed; the socket and the session. */
async function turnOf(
  fixture: string,
  folder: string = context().workspace,
): Promise<{ socket: E2eSocket; sessionId: string }> {
  const socket = await connected(context().user);
  const sessionId = await startSession(socket, folder);
  const mark = socket.frames.length;
  prompt(socket, sessionId, fixture);
  await answeredUntilTheTurnEnds(socket, () => true, 'refused by the e2e', mark);
  return { socket, sessionId };
}

/** One scripted turn on a fresh session, the session closed after; the session. */
async function closedTurnOf(fixture: string, folder?: string): Promise<string> {
  const { socket, sessionId } = await turnOf(fixture, folder);
  await closeSession(socket, sessionId);
  return sessionId;
}

/** The invocations of a session, as the timeline lists them — none while it has no line yet. */
async function invocationsOf(sessionId: string): Promise<
  readonly {
    id: string;
    toolUseId: string | null;
    subject: { command?: string };
    outcome: { state: string };
  }[]
> {
  const response = await callApi(
    context().user,
    `/audit/timeline?${new URLSearchParams({ sessionId, types: 'invocations' }).toString()}`,
  );
  // A session with no line on the trail yet reads as somebody else's (`own-session.ts`): nothing to
  // list, for a poll to ask again — never a crash that ends the poll at its first look.
  if (response.status === 403) {
    return [];
  }
  expect(response.status).toBe(200);
  const page = (await response.json()) as {
    items: {
      invocation: {
        id: string;
        toolUseId: string | null;
        subject: { command?: string };
        outcome: { state: string };
      };
    }[];
  };
  return page.items.map((item) => item.invocation);
}

/** The row of the list that carries `text`. */
const rowWith = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });

/** The story of the item open beside the list. */
const detailPanel = (page: Page) => page.getByRole('complementary', { name: expected.detail });

test(`14·S-140, S-141, S-143 — a failed command told whole, found by the selectors, kept by its link`, async ({
  page,
  context: browser,
}) => {
  const sessionId = await closedTurnOf('outcome-turn');
  await browser.grantPermissions(['clipboard-read', 'clipboard-write']);

  // S-140: the row says what ran, who allowed it, and how it ended; the detail tells it in words.
  await openSignedIn(page, explained.user, `/audit?session=${sessionId}`);
  const failed = rowWith(page, expected.failedCommand);
  await expect(failed).toHaveCount(1);
  await expect(failed.getByText(expected.failed)).toBeVisible();
  await expect(failed.getByText(expected.byYou)).toBeVisible();
  await failed.locator('[data-audit-row]').first().click();
  const story = detailPanel(page);
  await expect(story.getByText(expected.exitCode)).toBeVisible();
  await expect(story.getByText(new RegExp(expected.failedStory))).toBeVisible();

  // S-143: axe, with the detail and the help open.
  await page.getByRole('button', { name: expected.help }).click();
  expect(await violationsOn(page, ['wcag2a', 'wcag2aa'])).toEqual([]);

  // S-141: the session by its selector, grouped by turn, opened by the keyboard, its link copied —
  // and a reload is the same item open.
  await page.goto('/audit');
  await page.getByRole('combobox', { name: 'Session', exact: true }).selectOption(sessionId);
  await page.getByRole('combobox', { name: 'Group by' }).selectOption('turn');
  await expect(rowWith(page, expected.failedCommand)).toHaveCount(1);
  const opener = rowWith(page, expected.failedCommand).locator('[data-audit-row]').first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(detailPanel(page).getByText(expected.exitCode)).toBeVisible();
  await detailPanel(page).getByRole('button', { name: 'Copy link' }).click();
  await expect(detailPanel(page).getByRole('button', { name: expected.copied })).toBeVisible();
  const copied = String(await page.evaluate('navigator.clipboard.readText()'));
  expect(copied).toMatch(/\/audit\/invocations\/[0-9A-Z]{26}$/);

  await page.reload();
  await expect(detailPanel(page).getByText(expected.exitCode)).toBeVisible();
});

test('14·S-142 — on a phone: cards, the detail as a page, and back to the list', async ({
  page,
}) => {
  const sessionId = await closedTurnOf('outcome-turn');
  await page.setViewportSize({ width: 390, height: 844 });

  await openSignedIn(page, explained.user, `/audit?session=${sessionId}`);
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button').filter({ hasText: expected.failedCommand }).first().click();
  await page.waitForURL(/\/audit\/invocations\/[0-9A-Z]{26}$/);
  await expect(page.getByText(expected.exitCode)).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('button').filter({ hasText: expected.failedCommand })).toHaveCount(1);
});

test('14·S-144 — a saved view survives a reload and opens in a second browser of the same person', async ({
  page,
  browser,
}) => {
  const name = `e2e view ${String(Date.now())}`;
  await openSignedIn(page, explained.user, '/audit');
  await page.goto('/audit?decision=denied');
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByRole('menuitem', { name: 'Save these filters as a view…' }).click();
  await page.getByLabel('Name of the view').fill(name);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForURL(/view=/);

  await page.reload();
  await page.getByRole('button', { name: 'Saved views' }).click();
  await expect(page.getByRole('menuitem', { name })).toBeVisible();

  const second = await browser.newContext();
  try {
    const other = await second.newPage();
    await openSignedIn(other, explained.user, '/audit');
    await other.getByRole('button', { name: 'Saved views' }).click();
    await other.getByRole('menuitem', { name }).click();
    await other.waitForURL(/decision=/);
    await expect(other.getByText('Decision: denied')).toBeVisible();
  } finally {
    await second.close();
    const views = (await (await callApi(context().user, '/audit/views')).json()) as {
      views: { id: string; name: string }[];
    };
    for (const view of views.views.filter((candidate) => candidate.name === name)) {
      await callApi(context().user, `/audit/views/${view.id}`, { method: 'DELETE' });
    }
  }
});

test('14·S-149 — a command interrupted while it ran reads "interrupted"', async ({ page }) => {
  const socket = await connected(context().user);
  const sessionId = await startSession(socket, context().workspace);
  try {
    // A turn that holds until somebody stops it: the command is allowed, runs, and is interrupted.
    const mark = socket.frames.length;
    prompt(socket, sessionId, 'outcome-interrupt-turn', 'do the work [hold:ran]');
    // Whatever it asks is allowed, alongside; once the command has started, it is interrupted.
    void answeredUntilTheTurnEnds(socket, () => true, 'refused by the e2e', mark).catch(
      () => undefined,
    );
    // The command is on the trail and running — its `PreToolUse` came after `tool.started` reached
    // the socket — before it is stopped.
    await expect
      .poll(
        async () => (await invocationsOf(sessionId)).map((invocation) => invocation.outcome.state),
        { timeout: 60_000 },
      )
      .toEqual(['running']);
    const stopped = socket.frames.length;
    socket.send('session.interrupt', { sessionId });
    await socket.waitFor(
      (frame) =>
        socket.frames.indexOf(frame) >= stopped &&
        frame.type === 'session.statusChanged' &&
        (frame.payload as { status?: string }).status === 'idle',
      30_000,
    );
  } finally {
    await closeSession(socket, sessionId);
  }

  await openSignedIn(page, explained.user, `/audit?session=${sessionId}`);
  await expect(page.getByRole('row').filter({ hasText: expected.interrupted })).toHaveCount(1);
});

test('14·S-145 — an undo of a session is a fact of the trail, with its files', async ({ page }) => {
  const folder = scratch(context().workspace);
  fs.writeFileSync(path.join(folder, 'summary.md'), 'before the turn\n');
  const { socket, sessionId } = await turnOf('tool-turn', folder);
  try {
    const { checkpoints } = (await (
      await callApi(context().user, `/sessions/${sessionId}/checkpoints`)
    ).json()) as { checkpoints: { promptId: string }[] };
    socket.send('session.rewindFiles', { sessionId, promptId: checkpoints[0]?.promptId ?? '' });
    await expect
      .poll(() => fs.readFileSync(path.join(folder, 'summary.md'), 'utf8'))
      .toBe('before the turn\n');
  } finally {
    await closeSession(socket, sessionId);
  }

  await openSignedIn(page, explained.user, `/audit?session=${sessionId}&types=events`);
  const fact = page
    .getByRole('row')
    .filter({ hasText: `You undid what a turn wrote in ${folder}.` });
  await expect(fact).toHaveCount(1);
  await fact.locator('[data-audit-row]').first().click();
  const files = detailPanel(page).getByRole('region', { name: 'The files of this undo' });
  await expect(files.getByText(path.join(folder, 'summary.md'))).toBeVisible();
  await expect(files.getByText(expected.putBack)).toBeVisible();
});

test('14·S-146 — granting and revoking a rule are two facts, and the rule opens in its state', async ({
  page,
}) => {
  const pattern = `file.write(/workspace/e2e-audit-${String(Date.now())}.md)`;
  const created = await callApi(context().user, '/permission-rules', {
    method: 'POST',
    body: { pattern, decision: 'allow', scope: 'always' },
  });
  expect(created.status).toBe(201);
  const granted = (await created.json()) as { id: string };
  expect(
    (await callApi(context().user, `/permission-rules/${granted.id}`, { method: 'DELETE' })).status,
  ).toBe(200);

  await openSignedIn(page, explained.user, '/audit?types=events');
  await expect(
    page.getByRole('row').filter({ hasText: `run ${pattern} without asking` }),
  ).toHaveCount(1);
  const revoked = page.getByRole('row').filter({ hasText: `You revoked the rule ${pattern}` });
  await expect(revoked).toHaveCount(1);
  await openTheRuleOf(page, revoked, expected);
  await page.waitForURL(`**/rules/${granted.id}*`);
  await expect(page.getByText(expected.revokedStatus)).toBeVisible();
});

test('14·S-147 — from an invocation to its conversation, at the call', async ({ page }) => {
  const folder = scratch(context().workspace);
  const sessionId = await closedTurnOf('outcome-turn', folder);
  const call = (await invocationsOf(sessionId)).find((invocation) =>
    invocation.subject.command?.includes(expected.failedCommand),
  );
  expect(call).toBeDefined();

  await openSignedIn(page, explained.user, `/audit/invocations/${String(call?.id)}`);
  await page.getByRole('button', { name: expected.openConversation }).click();
  await page.waitForURL(/\/workbench\?/);
  await expect(page.locator(`[data-tool-use-id="${String(call?.toolUseId)}"]`)).toHaveAttribute(
    'data-revealed',
    'true',
    { timeout: 30_000 },
  );
});

test('14·S-148 — exporting CSV gives the rows of the filter, and the export is on the trail', async ({
  page,
}) => {
  const sessionId = await closedTurnOf('outcome-turn');
  const count = (await invocationsOf(sessionId)).length;

  await openSignedIn(page, explained.user, `/audit?session=${sessionId}`);
  await page.getByRole('button', { name: expected.exportOpen, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(`The file will have ${String(count)} invocations.`)).toBeVisible();
  await dialog.getByRole('radio', { name: expected.exportCsv }).check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  const text = fs.readFileSync(String(await download.path()), 'utf8');
  const lines = text.split('\r\n').filter((line) => line !== '');
  expect(lines[0]).toBe(expected.csvHeader);
  expect(lines).toHaveLength(count + 1);

  await page.goto('/audit?types=events');
  await expect(
    page.getByRole('row').filter({ hasText: `You exported the trail: ${String(count)} · csv.` }),
  ).not.toHaveCount(0);
});

test('14·S-150 — the permanent address of somebody else`s invocation says it is not theirs', async ({
  page,
}) => {
  const sessionId = await closedTurnOf('outcome-turn');
  const [first] = await invocationsOf(sessionId);

  await openSignedIn(page, expected.stranger, `/audit/invocations/${String(first?.id)}`);
  await expect(page.getByText(expected.forbidden)).toBeVisible();
});

/** A ULID minted at `at` — the id an entry written then would have had. */
function ulidAt(at: Date): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let time = at.getTime();
  let head = '';
  for (let index = 0; index < 10; index += 1) {
    head = (alphabet[time % 32] ?? '0') + head;
    time = Math.floor(time / 32);
  }
  // Crockford's alphabet has no I, L, O or U: the random half is spelled from it too.
  return `${head}E2EPRGE000000000`;
}

test('14·S-151 — an invocation the retention took says so at its permanent address', async ({
  page,
  browser,
}: {
  page: Page;
  browser: Browser;
}) => {
  const user = await signIn(browser, explained.user);
  const id = ulidAt(new Date(Date.now() - 100 * 24 * 60 * 60 * 1_000));
  await withDatabase(environment.databaseUrl, async (pool) => {
    await pool.query(
      `INSERT INTO "audit_entries" ("id", "user_id", "session_id", "tool_use_id", "tool_name", "input", "decision", "at")
       VALUES ($1, $2, '01J0E2EPURGESESSI0N0000000', 'tu-purged', 'Bash', '{}'::jsonb, 'recorded',
               now() - make_interval(days => 100))`,
      [id, user.userId],
    );
  });
  expect(purge(environment.databaseUrl).code).toBe(0);

  await openSignedIn(page, explained.user, `/audit/invocations/${id}`);
  await expect(page.getByText(expected.purgedTitle)).toBeVisible();
});
