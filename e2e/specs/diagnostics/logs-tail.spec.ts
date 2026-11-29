import { expect, test } from '@playwright/test';
import type { Envelope } from '@remote-claude/contracts';

import { openSignedIn } from '../../fixtures/auth';
import {
  backToTheConfiguredLevel,
  burstLine,
  discard,
  healthCard,
  healthReport,
  levelChangesSince,
  logBurst,
  logList,
  logsAddress,
  ownFolder,
  toTheTop,
  uniqueTag,
} from '../../fixtures/diagnostics';
import type { Burst } from '../../fixtures/diagnostics';
import { environment } from '../../fixtures/environment';
import {
  closeSession,
  connected,
  prompt,
  startSession,
  workspaceFor,
} from '../../fixtures/live-session';
import { closeTab, workbenchAddress } from '../../fixtures/workbench';
import { scenario } from '../../scenarios';

/**
 * The live follow under load, and the level raised with its safeguards — plan 18, F5, B-33: a burst
 * of the backend's log followed by the screen, which draws the `gap`, keeps answering the click and the
 * keyboard, and leaves a session on the same connection its pace (S-119); the backend's level raised
 * without a deadline, its indicator, the health's warning past the test stack's short threshold, and
 * "back", with both changes in the trail (S-120).
 */

const diagnostics = scenario('diagnostics');
const expected = diagnostics.expect as {
  burst: Omit<Burst, 'tag'> & { op: string };
  burstFixture: string;
  burstTurnWithinMs: number;
  elevatedWarnMinutes: number;
  configuredLevel: string;
  raisedLevel: string;
};

const context = workspaceFor(diagnostics.user);

/** A burst of this test's own, tagged so the follow and the screen read only its lines. */
function aBurst(prefix: string): Burst {
  const { lines, fillerLines, fillerBytes } = expected.burst;
  return { tag: uniqueTag(prefix), lines, fillerLines, fillerBytes };
}

/** Whether a frame is a batch of the follow carrying the line `text`. */
function carries(frame: Envelope, text: string): boolean {
  if (frame.type !== 'diag.logs.appended') {
    return false;
  }
  const { entries } = frame.payload as { entries: { msg: string }[] };
  return entries.some((entry) => entry.msg === text);
}

test.describe('the follow under a burst — plan 18, B-33', () => {
  test('18·S-119 — the screen follows a burst, draws the gap, and answers the click and the keyboard meanwhile', async ({
    page,
  }) => {
    const burst = aBurst('s119-screen');
    const last = burstLine(burst, burst.lines);
    await openSignedIn(
      page,
      diagnostics.user,
      logsAddress({ op: expected.burst.op, q: burst.tag }),
    );
    await expect(page.getByText('No line matches this view')).toBeVisible();

    await page.getByRole('button', { name: 'Follow live' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Following live.' })).toBeVisible();

    await logBurst(burst);
    await expect(logList(page)).toContainText(`e2e burst ${burst.tag} line`);

    // While the follow is still carrying it: a click, then the keyboard, each answered at once.
    const wrap = page.getByRole('button', { name: 'Wrap long lines' });
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-pressed', 'true', { timeout: 2_000 });
    await wrap.press('Space');
    await expect(wrap).toHaveAttribute('aria-pressed', 'false', { timeout: 2_000 });
    await expect(logList(page)).not.toContainText(last);

    // The burst arrives whole, the newest line last.
    await expect(logList(page)).toContainText(last, { timeout: 30_000 });

    // Where the follow began: the lines pushed out of the buffer before they could be sent, as a
    // divider with their count — never an invented line.
    await toTheTop(page);
    await expect(
      logList(page).getByText(/lines that left the buffer before they could be sent: \d+/),
    ).toBeVisible();
  });

  test('18·S-119 — on one connection, a session keeps its pace while the follow carries the burst', async () => {
    const burst = aBurst('s119-socket');
    const socket = await connected(context().user);
    const folder = ownFolder(context().workspace, 's119');

    try {
      const sessionId = await startSession(socket, folder);
      socket.send('diag.logs.follow', { filter: { op: expected.burst.op, q: burst.tag } });
      await socket.waitFor((frame) => frame.type === 'diag.logs.following');

      await logBurst(burst);
      const first = await socket.waitFor((frame) => frame.type === 'diag.logs.appended');
      expect((first.payload as { gap?: number }).gap ?? 0).toBeGreaterThan(0);

      // A turn of the session, sent while the batches of the burst are still coming.
      const sentAt = Date.now();
      prompt(socket, sessionId, expected.burstFixture);
      const completed = await socket.waitFor(
        (frame) => frame.type === 'turn.completed' && frame.sessionId === sessionId,
      );
      const took = Date.now() - sentAt;
      const lastBatch = await socket.waitFor(
        (frame) => carries(frame, burstLine(burst, burst.lines)),
        30_000,
      );

      // Its frames did not queue behind the log: the turn ended before the burst finished arriving.
      expect(took).toBeLessThan(expected.burstTurnWithinMs);
      expect(socket.frames.indexOf(completed)).toBeLessThan(socket.frames.indexOf(lastBatch));

      await closeSession(socket, sessionId);
    } finally {
      socket.close();
      discard(folder);
    }
  });
});

test.describe('the level raised, and back — plan 18, B-33', () => {
  test('18·S-120 — the indicator lights, the health warns past the threshold, "back" restores it, both in the trail', async ({
    page,
  }) => {
    // The threshold of the test stack is a minute (`RC_LOG_LEVEL_ELEVATED_WARN_MINUTES`); the health
    // keeps a run for 30 s. Waited on a condition, never on a clock.
    test.setTimeout(300_000);
    const since = new Date();
    const folder = ownFolder(context().workspace, 's120');

    try {
      await openSignedIn(page, diagnostics.user, logsAddress({}));
      await page.getByRole('button', { name: 'Levels' }).click();
      const control = page
        .getByRole('region')
        .filter({ has: page.getByRole('heading', { name: 'The backend’s level', level: 2 }) });
      await control
        .getByRole('combobox', { name: 'Level', exact: true })
        .selectOption(expected.raisedLevel);
      await control.getByRole('button', { name: 'Set the level' }).click();
      await expect(control).toContainText(
        `Now ${expected.raisedLevel} — configured ${expected.configuredLevel}.`,
      );
      await expect(control).toContainText('There is no deadline');

      // The indicator: the mark on the navigation, on every screen…
      await expect(page.getByRole('img', { name: 'The backend’s level is raised' })).toBeVisible();

      // …and the item of the status bar, in the workbench.
      await page.goto(`${environment.webUrl}${workbenchAddress(folder)}`);
      const indicator = page.getByRole('button', {
        name: `The backend logs at ${expected.raisedLevel}, above what it was configured with`,
      });
      await expect(indicator).toBeVisible();

      // Past the threshold, the health says so.
      await expect
        .poll(
          async () =>
            (await healthReport(context().user)).items.find((item) => item.id === 'logLevel')
              ?.status,
          { timeout: (expected.elevatedWarnMinutes * 60 + 90) * 1_000, intervals: [5_000] },
        )
        .toBe('warn');
      const health = await page.context().newPage();
      await health.goto(`${environment.webUrl}/diagnostics/health`);
      const card = healthCard(health, 'Level of the log');
      await expect(card).toHaveAttribute('data-status', 'warn');
      await expect(card).toContainText(
        'The backend has been logging above its configured level for a long time.',
      );
      await expect(card).toContainText('put the level back from the Logs screen');
      await health.close();

      // "Back", from the indicator itself: the configured level, and the indicator gone.
      await indicator.click();
      await page
        .getByRole('menuitem', { name: `Back to configured (${expected.configuredLevel})` })
        .click();
      await expect(indicator).toBeHidden();
      await expect(page.getByRole('img', { name: 'The backend’s level is raised' })).toHaveCount(0);

      // Both changes are in the trail, in order.
      await expect
        .poll(async () => (await levelChangesSince(context().user, since)).map((c) => c.details))
        .toEqual([
          { from: expected.configuredLevel, to: expected.raisedLevel },
          { from: expected.raisedLevel, to: expected.configuredLevel },
        ]);
    } finally {
      await backToTheConfiguredLevel(context().user);
      await closeTab(context().user, folder);
      discard(folder);
    }
  });
});
