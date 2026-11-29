import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { callApi } from '../fixtures/api';
import { openSignedIn, signIn } from '../fixtures/auth';
import {
  connectedStatus,
  openedSessionOf,
  recordedTurn,
  turnsEnded,
} from '../fixtures/claude-panel';
import { downloaded } from '../fixtures/diagnostics';
import { folderWith, literally } from '../fixtures/explorer';
import { sessionsOpened, workbenchSuite } from '../fixtures/folder-tree';
import { scrollsSideways, violationsOn, widerThanThePage } from '../fixtures/page-checks';
import type { ScreenChecks } from '../fixtures/page-checks';
import {
  breakdownRows,
  chartBars,
  detailTurns,
  dollars,
  forgetUsageZone,
  gotoUsage,
  keyUntilFocused,
  openUsageSignedIn,
  plantTurn,
  scriptedSession,
  usageAddress,
  usageCard,
  usageDetail,
  withoutBudgets,
} from '../fixtures/usage';
import type { UsageAddress } from '../fixtures/usage';
import { sendFirstPrompt, workbenchAddress } from '../fixtures/workbench';
import type { ScenarioUser } from '../scenarios';
import { scenario } from '../scenarios';

/**
 * The usage screen through the user's door — plan 16, F4 (B-30, B-32, B-33): the cost of each turn
 * of a session is its own share of the running total, never the total; the screen sums the turns,
 * stacks the models of a day, shows another user nothing, cuts the days in the user's zone, exports
 * what the table shows — and holds up to axe, to the keyboard alone and to a phone.
 *
 * The turns are scripted: each `result` replays the running totals of `modelUsage` a real run
 * recorded, so what is asserted here is the backend's difference between two recordings, never a
 * number the suite made up.
 */

const usage = scenario('usage-and-cost');
const expected = usage.expect as unknown as {
  turns: {
    first: string;
    second: string;
    firstCost: string;
    secondCost: string;
    total: string;
    basis: string;
  };
  switch: { first: string; second: string; firstModels: string[]; secondModels: string[] };
  stranger: ScenarioUser;
  forbidden: { status: number; code: string; message: string };
  emptyTitle: string;
  localDay: {
    timeZone: string;
    daysAgo: number;
    localTime: string;
    offset: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    costUsd: string;
    cost: string;
    zoneLine: string;
  };
  budget: { limit: string };
} & ScreenChecks;
const { turns } = expected;

const suite = workbenchSuite(usage.user);
const opened = sessionsOpened(suite.user);
withoutBudgets(suite.user);

/** A fresh folder of this test, under the root the user may open — its real path. */
function freshFolder(): string {
  return folderWith(suite.tree().gamma, {});
}

/**
 * The two scripted turns of {@link turns}, run in `folder` by a session of the suite, and the screen
 * then opened signed in on `search`, filtered to that folder.
 */
async function twoTurnsOnScreen(page: Page, folder: string, search: UsageAddress): Promise<void> {
  await scriptedSession(suite.user(), folder, [turns.first, turns.second]);
  await openUsageSignedIn(page, usage.user, usageAddress({ ...search, folder }));
}

/**
 * Opens a session in the tab of `folder` from the chat, the way a person does — the first prompt
 * replaying `first`, the second `second` — and answers the session, both turns ended.
 */
async function twoTurnsInTab(
  page: Page,
  folder: string,
  first: string,
  second: string,
): Promise<string> {
  await suite.openTab(folder);
  await openSignedIn(page, usage.user, workbenchAddress(folder));
  await expect(connectedStatus(page)).toBeVisible();

  await sendFirstPrompt(page, `say hello [fixture:${first}]`);
  const sessionId = await openedSessionOf(page);
  opened(sessionId);
  await expect(turnsEnded(page, 1)).toBeVisible();
  await recordedTurn(page, second);

  return sessionId;
}

/** `day` moved by `count` days — days as `YYYY-MM-DD`, never instants. */
function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
}

/** A day as the chart labels it in English — `Nov 27`. */
function dayLabel(day: string): string {
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    Date.parse(`${day}T00:00:00Z`),
  );
}

/** A count as the tables write it in English — `12,345`. */
function count(value: number): string {
  return new Intl.NumberFormat('en').format(value);
}

/** The lines of a CSV (RFC 4180), the byte order mark gone, each one its cells. */
function csvLines(text: string): string[][] {
  const lines: string[][] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  const body = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < body.length; index += 1) {
    const char = body[index] ?? '';
    if (quoted) {
      if (char === '"' && body[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      cells.push(cell);
      cell = '';
    } else if (char === '\n') {
      cells.push(cell.replace(/\r$/, ''));
      lines.push(cells);
      cells = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  return lines;
}

test.describe('the cost of each turn, on the screen — plan 16, B-30', () => {
  test('16·S-116 — two turns of one session: each costs its own delta, the detail lists both and the cards sum them', async ({
    page,
  }) => {
    const folder = freshFolder();
    const sessionId = await twoTurnsInTab(page, folder, turns.first, turns.second);

    // In the conversation: each turn says its own cost — the second is the difference of the two
    // running totals, never the second total.
    await expect(turnsEnded(page, 1)).toContainText(`Turn: ${turns.firstCost} ·`);
    await expect(turnsEnded(page, 2)).toContainText(`Turn: ${turns.secondCost} ·`);

    await gotoUsage(page, usageAddress({ tab: 'sessions', folder }));
    await expect(usageCard(page, 'Today')).toContainText(turns.total);
    await expect(usageCard(page, 'Today')).toContainText('· 2 turns');

    const rows = breakdownRows(page, 'Usage per session');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(turns.total);
    await rows.first().getByRole('rowheader').getByRole('button').click();

    await page.waitForURL((url) => url.pathname === `/usage/sessions/${sessionId}`);
    const listed = detailTurns(page);
    await expect(listed).toHaveCount(2);
    // Newest first.
    await expect(listed.nth(0)).toContainText(turns.secondCost);
    await expect(listed.nth(1)).toContainText(turns.firstCost);
    for (const turn of [listed.nth(0), listed.nth(1)]) {
      await expect(turn).toContainText(turns.basis);
    }
    await expect(usageDetail(page)).toContainText(turns.total);
  });

  test('16·S-117 — a model switch between the turns: the day of the chart stacks the two models', async ({
    page,
  }) => {
    const folder = freshFolder();
    const sessionId = await twoTurnsInTab(
      page,
      folder,
      expected.switch.first,
      expected.switch.second,
    );
    const models = [...new Set([...expected.switch.firstModels, ...expected.switch.secondModels])];

    await gotoUsage(page, usageAddress({ preset: 'today', folder }));
    // One day, one bar — with every model of the two turns in it.
    await expect(chartBars(page)).toHaveCount(1);
    for (const model of models) {
      await expect(chartBars(page).first()).toHaveAttribute(
        'aria-label',
        new RegExp(literally(model)),
      );
    }
    const legend = page.getByRole('list', { name: 'Models of the chart' }).getByRole('button');
    await expect(legend).toHaveCount(models.length);
    await expect(page.getByTestId('usage-chart-details').locator('li')).toHaveCount(models.length);

    // The first turn ran on one model, the second brought the other.
    await gotoUsage(
      page,
      usageAddress({ preset: 'today', folder }, `/usage/sessions/${sessionId}`),
    );
    const listed = detailTurns(page);
    await expect(listed).toHaveCount(2);
    const modelsOf = (turn: number): Promise<string[]> =>
      listed.nth(turn).locator('ul > li > span.font-code').allInnerTexts();
    await expect
      .poll(async () => (await modelsOf(1)).sort())
      .toEqual([...expected.switch.firstModels].sort());
    await expect
      .poll(async () => (await modelsOf(0)).sort())
      .toEqual([...expected.switch.secondModels].sort());
  });
});

test.describe('isolation, the local day and the export — plan 16, B-32', () => {
  test("16·S-119 — another user sees nothing of the first, and the link of the first's session says why", async ({
    browser,
    page,
  }) => {
    const folder = freshFolder();
    const own = await scriptedSession(suite.user(), folder, [turns.first]);
    const stranger = await signIn(browser, expected.stranger);

    // Through the API: refused, and said why.
    const refused = await callApi(stranger, `/usage/sessions/${encodeURIComponent(own.sessionId)}`);
    expect(refused.status).toBe(expected.forbidden.status);
    expect(((await refused.json()) as { error: { code: string } }).error.code).toBe(
      expected.forbidden.code,
    );

    // Through the screen: nothing — the empty state of somebody who never sent a prompt.
    await openUsageSignedIn(page, expected.stranger, '/usage');
    await expect(page.getByText(expected.emptyTitle, { exact: true })).toBeVisible();
    await expect(page.getByText(folder)).toHaveCount(0);

    // And the link of the first user's session, as it would be sent: the translated refusal.
    await gotoUsage(page, usageAddress({}, `/usage/sessions/${own.sessionId}`));
    await expect(usageDetail(page).getByRole('alert')).toContainText(expected.forbidden.message);
    await expect(
      usageDetail(page).getByRole('button', { name: 'Back to the usage' }),
    ).toBeVisible();
  });

  test.describe('in the zone of the browser', () => {
    test.use({ timezoneId: expected.localDay.timeZone });

    test('16·S-120 — a turn at 23:30 local time lands on the local day, not on the next one of UTC', async ({
      page,
    }) => {
      const local = expected.localDay;
      const folder = freshFolder();
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: local.timeZone }).format(
        new Date(),
      );
      const day = addDays(today, -local.daysAgo);
      const next = addDays(day, 1);
      const sessionId = await plantTurn({
        userId: suite.user().userId,
        folder,
        // 23:30 in São Paulo is 02:30 of the next day in UTC.
        completedAt: `${day}T${local.localTime}:00${local.offset}`,
        models: [
          {
            model: local.model,
            inputTokens: local.inputTokens,
            outputTokens: local.outputTokens,
            costUsd: local.costUsd,
          },
        ],
      });
      // A first visit: the screen records the zone of the browser, and cuts the days in it.
      await forgetUsageZone(suite.user().userId);

      const search = {
        preset: 'custom',
        from: addDays(day, -1),
        to: next,
        folder,
        granularity: 'day',
        table: true,
      };
      await openUsageSignedIn(page, usage.user, usageAddress(search));
      await expect(page.getByText(local.zoneLine)).toBeVisible();

      const table = page.getByRole('table', { name: 'Use by model, per period' });
      const rowOf = (of: string): ReturnType<Page['locator']> =>
        table
          .getByRole('row')
          .filter({ has: page.getByRole('rowheader', { name: dayLabel(of), exact: true }) });
      await expect(rowOf(day).getByRole('cell').last()).toHaveText(local.cost);
      await expect(rowOf(next).getByRole('cell').last()).toHaveText(dollars(0));

      // The turn itself says when it ended, in the same zone.
      await gotoUsage(page, usageAddress(search, `/usage/sessions/${sessionId}`));
      await expect(detailTurns(page)).toHaveCount(1);
      await expect(detailTurns(page).first()).toContainText(`${dayLabel(day)}, `);
      await expect(detailTurns(page).first()).toContainText('11:30 PM');
    });
  });

  test('16·S-121 — the CSV downloaded from the screen carries the totals of the filtered table', async ({
    page,
  }) => {
    const folder = freshFolder();
    await twoTurnsOnScreen(page, folder, { tab: 'folders' });
    const row = breakdownRows(page, 'Usage per folder');
    await expect(row).toHaveCount(1);
    await expect(row.first()).toContainText(turns.total);

    await page.getByRole('button', { name: 'Export CSV' }).click();
    const text = await downloaded(page, () =>
      page.getByRole('menuitem', { name: 'One line per turn' }).click(),
    );
    await expect(page.getByRole('status').filter({ hasText: /^Saved .+\.csv\.$/ })).toBeVisible();

    const [header = [], ...lines] = csvLines(text);
    const column = (name: string): number => header.indexOf(name);
    const sum = (name: string): number =>
      lines.reduce((total, line) => total + Number(line[column(name)] || 0), 0);
    expect(lines.length).toBeGreaterThan(0);
    expect(new Set(lines.map((line) => line[column('folder')]))).toEqual(new Set([folder]));

    // Cell by cell, the row of the table: turns, the four kinds of token, the cost.
    const cells = row.first().getByRole('cell');
    await expect(cells.nth(0)).toHaveText(
      count(new Set(lines.map((line) => line[column('turnId')])).size),
    );
    await expect(cells.nth(1)).toHaveText(count(sum('inputTokens')));
    await expect(cells.nth(2)).toHaveText(count(sum('outputTokens')));
    await expect(cells.nth(3)).toHaveText(count(sum('cacheReadTokens')));
    await expect(cells.nth(4)).toHaveText(count(sum('cacheWriteTokens')));
    await expect(cells.nth(6)).toHaveText(dollars(sum('costUsd')));
  });
});

test.describe('axe, the keyboard and the phone — plan 16, B-33', () => {
  for (const theme of expected.themes) {
    test(`16·S-122 — axe finds nothing on the usage screen, its tables and the budgets (${theme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const folder = freshFolder();
      // A budget of the folder before the screen opens: the budgets tab has one to draw.
      const created = await callApi(suite.user(), '/usage/budgets', {
        method: 'POST',
        body: { scope: 'folder', folder, period: 'day', limit: expected.budget.limit },
      });
      expect(created.status).toBe(200);
      await twoTurnsOnScreen(page, folder, {});
      await expect(chartBars(page).first()).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the overview').toEqual([]);

      await page.getByRole('button', { name: 'View as table' }).click();
      await expect(page.getByRole('table', { name: 'Use by model, per period' })).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the chart as a table').toEqual([]);

      await page.getByRole('tab', { name: 'Sessions' }).click();
      await expect(breakdownRows(page, 'Usage per session')).toHaveCount(1);
      await breakdownRows(page, 'Usage per session')
        .first()
        .getByRole('rowheader')
        .getByRole('button')
        .click();
      await expect(detailTurns(page)).toHaveCount(2);
      expect(await violationsOn(page, expected.tags), 'the sessions and a detail').toEqual([]);

      await page.getByRole('tab', { name: 'Budgets' }).click();
      await expect(page.getByRole('list', { name: 'Your budgets' })).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'the budgets').toEqual([]);

      await page.getByRole('button', { name: 'New budget' }).click();
      const editor = page.getByRole('dialog', { name: 'New budget' });
      await expect(editor).toBeVisible();
      expect(await violationsOn(page, expected.tags), 'a new budget').toEqual([]);
      await editor.getByRole('button', { name: 'Cancel' }).click();
      await expect(editor).toBeHidden();
    });
  }

  test('16·S-122 — the chart and the tables by the keyboard alone, and the chart as a table', async ({
    page,
  }) => {
    await twoTurnsOnScreen(page, freshFolder(), { preset: '7d' });

    // The bars: the busiest day has the focus first; the arrows, Home and End walk the rest.
    const bars = chartBars(page);
    await expect(bars).toHaveCount(7);
    const details = page.getByTestId('usage-chart-details');
    await keyUntilFocused(page, bars.last());
    await expect(bars.last()).toHaveAttribute('aria-label', new RegExp(literally(turns.total)));
    await expect(details).toContainText(turns.total);
    await page.keyboard.press('Home');
    await expect(bars.first()).toBeFocused();
    await expect(bars.first()).toHaveAttribute('aria-label', /: no use$/);
    await expect(details).toContainText(dollars(0));
    await page.keyboard.press('ArrowRight');
    await expect(bars.nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(bars.last()).toBeFocused();
    await expect(details).toContainText(turns.total);

    // "View as table", by the keyboard: the same days, in a table.
    await keyUntilFocused(page, page.getByRole('button', { name: 'View as table' }), 'Shift+Tab');
    await page.keyboard.press('Enter');
    const asTable = page.getByRole('table', { name: 'Use by model, per period' });
    await expect(asTable.locator('tbody > tr')).toHaveCount(7);
    await expect(page.getByRole('button', { name: 'View as chart' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // The tabs by their arrows, then a table: ordered by a header, a row's detail opened.
    await keyUntilFocused(page, page.getByRole('tab', { name: 'Overview' }), 'Shift+Tab');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Sessions' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const cost = page.getByRole('columnheader', { name: 'Cost', exact: true });
    await expect(cost).toHaveAttribute('aria-sort', 'descending');
    await keyUntilFocused(page, cost.getByRole('button'));
    await page.keyboard.press('Enter');
    await expect(cost).toHaveAttribute('aria-sort', 'ascending');

    const rowName = breakdownRows(page, 'Usage per session')
      .first()
      .getByRole('rowheader')
      .getByRole('button');
    await keyUntilFocused(page, rowName);
    await page.keyboard.press('Enter');
    await expect(detailTurns(page)).toHaveCount(2);
  });

  test('16·S-122 — on a phone: nothing scrolls sideways, and the tables become lists', async ({
    page,
  }) => {
    await page.setViewportSize(expected.phoneViewport);
    await twoTurnsOnScreen(page, freshFolder(), {});
    await expect(chartBars(page).first()).toBeVisible();
    expect(await widerThanThePage(page), 'the overview').toEqual([]);
    expect(await scrollsSideways(page)).toBe(false);

    await page.getByRole('tab', { name: 'Sessions' }).click();
    const list = page.getByRole('list', { name: 'Rows of the usage' });
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toContainText(turns.total);
    await expect(page.getByRole('table', { name: 'Usage per session' })).toHaveCount(0);
    expect(await widerThanThePage(page), 'the sessions').toEqual([]);
    expect(await scrollsSideways(page)).toBe(false);

    // The detail is a sheet on a phone.
    await list.getByRole('listitem').first().getByRole('button').first().click();
    await expect(page.getByRole('dialog', { name: 'Detail' })).toBeVisible();
    await expect(detailTurnsOnAPhone(page)).toHaveCount(2);
    expect(await scrollsSideways(page)).toBe(false);
  });
});

/** The turns of the detail when it is a sheet — on a phone. */
function detailTurnsOnAPhone(page: Page): ReturnType<Page['locator']> {
  return page
    .getByRole('dialog', { name: 'Detail' })
    .getByRole('list', { name: 'Turns', exact: true })
    .locator(':scope > li');
}
