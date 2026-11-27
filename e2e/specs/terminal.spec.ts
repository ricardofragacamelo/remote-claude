import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

import { callApi } from '../fixtures/api';
import { openSignedIn, submitCredentials } from '../fixtures/auth';
import { workbenchSuite } from '../fixtures/folder-tree';
import { scrollsSideways, violationsOn } from '../fixtures/page-checks';
import { workbenchAddress } from '../fixtures/workbench';
import { scenario } from '../scenarios';
import type { ScenarioUser } from '../scenarios';

/**
 * The integrated terminal through the user's door — plan 12, F3 (B-24, B-25): a real shell behind a
 * real xterm.js, opened, typed into, resized, reloaded, split, searched and followed to the editor;
 * and the refusals that make it safe, the environment without the backend's secrets and the trail
 * that keeps no keystroke.
 *
 * The run's allowlist turns the terminal on for `dev` and not for `approver`
 * (`scripts/lib/stack.mjs`, B-23); the step-up window, the grace and the TTL are at their floors.
 */

const terminal = scenario('terminal');
const expected = terminal.expect as {
  outsider: ScenarioUser;
  stepUpWindowMs: number;
  graceMs: number;
  disabledTitle: string;
  stepUpTitle: string;
  themes: ('light' | 'dark')[];
  tags: string[];
};

const suite = workbenchSuite(terminal.user);

/** Every terminal pane on screen. */
function panes(page: Page): Locator {
  return page.getByRole('region', { name: /^Terminal\b/ });
}

/** What a pane's screen shows, as the DOM renderer draws it. */
function screenOf(pane: Locator): Locator {
  return pane.locator('.xterm-rows');
}

/** Shows the terminal tab of the bottom panel, the way the shortcut does. */
async function showTerminal(page: Page): Promise<void> {
  // The panel's own toggle says whether it is open — read it, never guess from what is drawn yet.
  const toggle = page.getByRole('button', { name: 'Show or hide the panel' }).first();
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
    await toggle.click();
  }
  await page.getByRole('tab', { name: 'Terminal', exact: true }).click();
}

/** Opens one more terminal from the panel, and answers its pane. */
async function newTerminal(page: Page): Promise<Locator> {
  const before = await panes(page).count();
  await page.getByRole('button', { name: 'New terminal' }).first().click();
  await expect(panes(page)).toHaveCount(before + 1);
  // By its index, never `.last()`: a locator is resolved when used, and a split adds a later pane.
  const pane = panes(page).nth(before);
  await expect(pane.getByRole('status', { name: /Connecting/ })).toHaveCount(0);
  return pane;
}

/** Types a line into a pane, and waits until `marker` is on its screen. */
async function run(page: Page, pane: Locator, line: string, marker: string): Promise<void> {
  // Only once the shell has drawn something — a pane a split just opened has no prompt yet, and what
  // is typed before it is lost. xterm.js takes the keys through its own hidden textarea.
  await expect(screenOf(pane)).toHaveText(/\S/, { timeout: 15_000 });
  await pane.locator('textarea.xterm-helper-textarea').focus();
  await page.keyboard.type(line);
  await page.keyboard.press('Enter');
  await expect(screenOf(pane)).toContainText(marker, { timeout: 15_000 });
}

/**
 * Signs in on the folder tab of `folder` (a real path), shows the terminal and opens one — the start
 * of almost every test here. Answers the pane.
 */
async function terminalIn(page: Page, folder: string): Promise<Locator> {
  await signedInOn(page, folder);
  return newTerminal(page);
}

/** Signs `user` in on the folder tab of `folder`, with the terminal tab of the panel shown. */
async function signedInOn(
  page: Page,
  folder: string,
  user: ScenarioUser = terminal.user,
): Promise<void> {
  await openSignedIn(page, user, workbenchAddress(folder));
  await showTerminal(page);
}

/** A folder of this test's own tree, by its real path. */
function folderOf(which: 'alpha' | 'gamma'): string {
  return fs.realpathSync(suite.tree()[which]);
}

/** The terminals the server still holds for this folder. */
async function listed(folder: string): Promise<readonly unknown[]> {
  const response = await callApi(
    suite.user(),
    `/terminals?${new URLSearchParams({ folder }).toString()}`,
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { terminals: readonly unknown[] }).terminals;
}

test.describe('the terminal, through the user’s door — plan 12, F3', () => {
  test(`${terminal.id} — opens in the folder, and echoes back — S-164`, async ({ page }) => {
    const folder = folderOf('alpha');
    const pane = await terminalIn(page, folder);

    await run(page, pane, 'echo "cwd=$(pwd)"', `cwd=${folder}`);
    await run(page, pane, 'echo marker-$((20+22))', 'marker-42');
  });

  test('12·S-165 — resizing the window changes the size the shell sees', async ({ page }) => {
    const folder = folderOf('alpha');
    await page.setViewportSize({ width: 1400, height: 900 });
    const pane = await terminalIn(page, folder);
    // Maximized, the panel follows the window's height — the side bars no longer absorb the change.
    await page.getByRole('button', { name: 'Maximize the panel' }).first().click();
    const sizeNow = async (): Promise<string | undefined> => {
      await run(page, pane, 'clear; echo "size=$(stty size)"', 'size=');
      return /size=(\d+ \d+)/.exec((await screenOf(pane).textContent()) ?? '')?.[1];
    };
    // Settled once two readings agree — so the change below is the window's, not the maximize's.
    let before: string | undefined;
    await expect(async () => {
      before = await sizeNow();
      expect(before).toBeDefined();
      expect(await sizeNow()).toBe(before);
    }).toPass({ timeout: 15_000 });

    await page.setViewportSize({ width: 1400, height: 600 });
    await expect(async () => {
      const after = await sizeNow();
      expect(after).toBeDefined();
      expect(after).not.toBe(before);
    }).toPass({ timeout: 15_000 });
  });

  test('12·S-166 — a reload inside the grace brings the same terminal back, with its scrollback', async ({
    page,
  }) => {
    const folder = folderOf('alpha');
    const pane = await terminalIn(page, folder);
    await run(page, pane, 'echo before-reload-$((3*3))', 'before-reload-9');
    expect(await listed(folder)).toHaveLength(1);

    await page.reload();
    await showTerminal(page);

    await expect(panes(page)).toHaveCount(1);
    await expect(screenOf(panes(page).first())).toContainText('before-reload-9');
    expect(await listed(folder)).toHaveLength(1);
    await run(page, panes(page).first(), 'echo after-reload-$((4*4))', 'after-reload-16');
  });

  test('12·S-167 — two folder tabs, two terminals, each born in its own folder', async ({
    page,
  }) => {
    const alpha = folderOf('alpha');
    const gamma = folderOf('gamma');
    await run(page, await terminalIn(page, alpha), 'echo "here=$(pwd)"', `here=${alpha}`);

    await page.goto(workbenchAddress(gamma));
    await showTerminal(page);
    const inGamma = await newTerminal(page);
    await run(page, inGamma, 'echo "here=$(pwd)"', `here=${gamma}`);

    // Each folder tab keeps its own: the one of gamma never shows alpha's.
    await expect(panes(page)).toHaveCount(1);
    expect(await listed(alpha)).toHaveLength(1);
    expect(await listed(gamma)).toHaveLength(1);
  });

  test('12·S-168 — split, find in the scrollback, and follow a path to the editor', async ({
    page,
  }) => {
    const folder = folderOf('alpha');
    fs.writeFileSync(path.join(folder, 'notes.txt'), 'first line\nsecond line\n');
    const first = await terminalIn(page, folder);

    // Find in the scrollback, while this is the one terminal of the panel.
    await run(page, first, 'echo needle-1; echo hay; echo needle-2', 'needle-2');
    await page.getByRole('button', { name: 'Find in the terminal' }).first().click();
    const find = page.getByRole('search', { name: 'Find in the terminal' });
    await find.getByRole('searchbox', { name: 'Find' }).fill('needle-');
    await expect(find.getByRole('status')).toContainText(/of [2-9]/);
    await page.keyboard.press('Escape');

    // Follow a path to the editor: the mouse over the text, as a person points at it — xterm.js finds
    // the link under the pointer.
    await run(page, first, 'echo notes.txt:2:1', 'notes.txt:2:1');
    const box = await screenOf(first).getByText('notes.txt:2:1').last().boundingBox();
    expect(box).not.toBeNull();
    const target = box as { x: number; y: number; width: number; height: number };
    await page.mouse.move(target.x + 4, target.y + target.height / 2);
    await page.mouse.click(target.x + 4, target.y + target.height / 2);
    // The editor's own tab of the file, the current one — opened by the link, not by the Explorer.
    await expect(
      page.getByTestId('editor').getByRole('button', { name: 'notes.txt', exact: true }),
    ).toHaveAttribute('aria-current', 'page', { timeout: 15_000 });

    // Split: a second terminal beside the first, each with its own shell — the panel maximized first,
    // or each half is a score of columns and the prompt alone scrolls what it printed out of view.
    await showTerminal(page);
    await page.getByRole('button', { name: 'Maximize the panel' }).first().click();
    await page.getByRole('button', { name: 'Split terminal' }).first().click();
    await expect(panes(page)).toHaveCount(2);
    await run(page, panes(page).nth(1), 'echo second-$((5+5))', 'second-10');
    await expect(screenOf(first)).not.toContainText('second-10');
  });

  test('12·S-169 — a closed folder tab leaves no terminal once the grace is over', async ({
    page,
  }) => {
    const folder = folderOf('gamma');
    await run(page, await terminalIn(page, folder), 'echo kept', 'kept');
    expect(await listed(folder)).toHaveLength(1);

    await page.getByRole('button', { name: `Close ${path.basename(folder)}` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(/grace/);
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();

    await expect
      .poll(() => listed(folder), { timeout: expected.graceMs * 4, intervals: [1_000] })
      .toHaveLength(0);
  });

  test('12·S-172 — the shell has none of the backend’s secrets in its environment', async ({
    page,
  }) => {
    const pane = await terminalIn(page, folderOf('alpha'));

    await run(
      page,
      pane,
      `echo "secrets=$(env | grep -cE '^(DATABASE_URL|OIDC_|RC_)')"`,
      'secrets=',
    );
    await expect(screenOf(pane)).toContainText('secrets=0');
  });

  test('12·S-173 — the trail has the opening and the closing, and nothing that was typed', async ({
    page,
  }) => {
    const folder = folderOf('alpha');
    const typed = `typed-marker-${String(Date.now())}`;
    const pane = await terminalIn(page, folder);
    await run(page, pane, `echo ${typed}`, typed);

    await page.getByRole('button', { name: 'Kill the terminal' }).first().click();
    // Killed, the terminal leaves the panel: what is left is the empty state.
    await expect(page.getByText('No terminal open in this folder')).toBeVisible();

    await expect(async () => {
      const response = await callApi(suite.user(), '/audit-events?kind=terminal.');
      expect(response.status).toBe(200);
      const text = await response.text();
      const kinds = (
        JSON.parse(text) as { events: { kind: string; subjectLabel: string }[] }
      ).events
        .filter((item) => item.subjectLabel === folder)
        .map((item) => item.kind);
      expect(kinds).toEqual(expect.arrayContaining(['terminal.opened', 'terminal.closed']));
      expect(text).not.toContain(typed);
    }).toPass({ timeout: 15_000 });
  });

  test('12·S-142 — on a phone the panel is a view, with no sideways scroll', async ({ page }) => {
    const folder = folderOf('alpha');
    await page.setViewportSize({ width: 390, height: 844 });
    await openSignedIn(page, terminal.user, workbenchAddress(folder));
    await page.getByRole('button', { name: 'Panel' }).first().click();
    await page.getByRole('tab', { name: 'Terminal', exact: true }).click();
    await run(page, await newTerminal(page), 'echo phone-ok', 'phone-ok');

    expect(await scrollsSideways(page)).toBe(false);
  });

  for (const theme of expected.themes) {
    test(`12·S-174 — axe finds no violation in the panel with a terminal open (${theme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const folder = folderOf('alpha');
      await run(page, await terminalIn(page, folder), 'echo axe', 'axe');

      expect(await violationsOn(page, expected.tags), 'the panel').toEqual([]);
    });
  }
});

test.describe('the refusals, through the user’s door — plan 12, B-25', () => {
  test('12·S-170 — somebody the terminal is off for is told why, and no shell starts', async ({
    page,
  }) => {
    const folder = folderOf('alpha');
    // `approver` may open the root, but the run's allowlist leaves the terminal off for them.
    await signedInOn(page, folder, expected.outsider);

    await expect(page.getByText(expected.disabledTitle)).toBeVisible();
    await expect(page.getByRole('button', { name: 'New terminal', exact: true })).toBeDisabled();
    await expect(panes(page)).toHaveCount(0);
  });

  test('12·S-171, S-23 — a stale sign-in is refused, re-signed at the provider, and opens on a click', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const folder = folderOf('alpha');
    await signedInOn(page, folder);

    // Past the step-up window: the sign-in that opened the page no longer counts as recent.
    await page.waitForTimeout(expected.stepUpWindowMs + 2_000);
    await page.getByRole('button', { name: 'New terminal' }).first().click();
    const dialog = page.getByRole('dialog', { name: expected.stepUpTitle });
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Sign in again' }).click();
    // `max_age` makes the provider ask for the password again, even with its session alive.
    await expect(page.locator('#password')).toBeVisible({ timeout: 15_000 });
    await submitCredentials(page, terminal.user);
    await page.waitForURL(`**${workbenchAddress(folder)}*`);
    await showTerminal(page);

    // Back with a fresh sign-in: the button is there, and nothing opened on its own.
    await expect(panes(page)).toHaveCount(0);
    await run(page, await newTerminal(page), 'echo stepped-up', 'stepped-up');
  });
});
