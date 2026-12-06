import { expect, test } from '@playwright/test';
import type { Envelope } from '@remote-claude/contracts';

import { openSignedIn } from '../fixtures/auth';
import { environment } from '../fixtures/environment';
import {
  closeSession,
  connected,
  permissionAsked,
  prompt,
  startSession,
  workspaceFor,
} from '../fixtures/live-session';
import { offeredPattern, revokeQuietly, ruleGrantedFor } from '../fixtures/rules';
import type { ListedRule } from '../fixtures/rules';
import { scenario } from '../scenarios';

/**
 * The addresses of the app after plan 06, through the door a person uses — F6, B-39 (S-163).
 *
 * The screens that kept an address open on it, deep link and all: the trail filtered by its search,
 * one rule by its id. The ones D-07 removed — a session, the history — fall on the "not found" of the
 * app, translated, and never on a blank page or on a screen that happens to match.
 */

const routes = scenario('workbench-routes');
const expected = routes.expect as {
  removed: string[];
  notFound: { en: string; 'pt-BR': string };
};

const context = workspaceFor(routes.user);

test(`${routes.id} — ${routes.title}: the screens that stay`, async ({ page }) => {
  const socket = await connected(context().user);
  const sessionId = await startSession(socket, context().workspace);
  let rule: ListedRule | undefined;

  try {
    // A rule of this test's own, from the question a turn asks.
    prompt(socket, sessionId, 'tool-turn');
    const request = await permissionAsked(socket);
    const pattern = offeredPattern(request, 'project');
    const { requestId } = request.payload as { requestId: string };
    socket.respond(request, { requestId, decision: 'allow', scope: 'project' });
    await socket.waitFor(
      (frame: Envelope) =>
        frame.type === 'permission.resolved' &&
        (frame.payload as { requestId?: string }).requestId === requestId,
    );
    rule = await ruleGrantedFor(context().user, pattern);

    // `/rules/$ruleId` redirects to its own default search the moment it loads (plan 15, B-21),
    // and the desktop panel opens beside the list, not over it — the list behind it can show the
    // same pattern too, so the proof is scoped to the panel itself, by its own `aria-label`
    // (`permission.ruleDetail.label`), never a heading level or text this screen owned before.
    await openSignedIn(page, routes.user, `/rules/${rule.id}?tab=active&sort=grantedAt&order=desc`);
    const detail = page.getByLabel('Details of the rule');
    await expect(detail.getByText(pattern, { exact: true })).toBeVisible();

    const filtered = new URLSearchParams({ sessionId, toolName: 'Write' }).toString();
    await page.goto(`/audit?${filtered}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'What ran on your machine' }),
    ).toBeVisible();
    // An older link, by the names the trail had before plan 14: the same filters, now as the chips
    // that remove them.
    const filters = page.getByRole('list', { name: 'Filters in effect' });
    await expect(filters.getByText(`Session: ${sessionId}`)).toBeVisible();
    await expect(filters.getByText('Tool: Write')).toBeVisible();
  } finally {
    if (rule !== undefined) {
      await revokeQuietly(context().user, rule.id);
    }
    await closeSession(socket, sessionId);
  }
});

test(`${routes.id} — ${routes.title}: the removed ones`, async ({ page, browser }) => {
  // Any signed-in screen does — `/rules` redirects to its own default search the moment it loads
  // (plan 15, B-21), which this test has no reason to care about at all.
  await openSignedIn(page, routes.user, '/');

  for (const address of expected.removed) {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1, name: expected.notFound.en })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to the start' })).toBeVisible();
  }

  // In the other language of the app, by the browser's own preference.
  const portuguese = await browser.newContext({ locale: 'pt-BR' });
  try {
    const other = await portuguese.newPage();
    await other.goto(`${environment.webUrl}${expected.removed[0] ?? '/history'}`);
    await expect(
      other.getByRole('heading', { level: 1, name: expected.notFound['pt-BR'] }),
    ).toBeVisible();
  } finally {
    await portuguese.close();
  }
});
