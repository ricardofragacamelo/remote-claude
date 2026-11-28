import { expect, test, type Page } from '@playwright/test';

import { recordedTurn } from '../fixtures/claude-panel';
import { sessionsOpened, workbenchSuite } from '../fixtures/folder-tree';
import { sessionInFolder } from '../fixtures/workbench';
import { scenario } from '../scenarios';

/**
 * The Output tab of the bottom panel through the browser — plan 12, B-18.
 *
 * What only the whole stack can say: the timeline keeps only the end of a command's output
 * (`tool.completed`'s summary), so the tab reads the whole of it from the transcript, by the same
 * route the conversation reads it when a row unfolds. A scripted `seq 1 600` is the proof: its end
 * is the last lines, and only the whole output starts with `1`.
 */

const output = scenario('output-tab');
const expected = output.expect as {
  fixture: string;
  command: string;
  first: string;
  last: string;
  lines: number;
};
const suite = workbenchSuite(output.user);
const opened = sessionsOpened(suite.user);

/** Shows the Output tab of the bottom panel. */
async function showOutput(page: Page): Promise<void> {
  // The panel's own toggle says whether it is open — read it, never guess from what is drawn yet.
  const toggle = page.getByRole('button', { name: 'Show or hide the panel' }).first();
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
    await toggle.click();
  }
  await page.getByRole('tab', { name: 'Output', exact: true }).click();
}

test.describe(`${output.id} — ${output.title}`, () => {
  test('a command of hundreds of lines is shown whole, from its first line to its last, and copied whole', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await sessionInFolder(page, suite, output.user, opened);
    await recordedTurn(page, expected.fixture, [], 'run it');

    await showOutput(page);
    const runs = page.getByRole('list', { name: 'Shell commands of the agent' });
    const run = runs.getByRole('listitem').filter({ hasText: expected.command });
    await expect(run).toBeVisible();

    // The whole output, not the end the timeline kept: the first line is there, and the last.
    const text = run.locator('pre');
    await expect
      .poll(async () => (await text.innerText()).trim().split('\n'))
      .toHaveLength(expected.lines);
    const lines = (await text.innerText()).trim().split('\n');
    expect(lines[0]?.trim()).toBe(expected.first);
    expect(lines.at(-1)?.trim()).toBe(expected.last);

    // Copied, it is what is shown: the line of the command, then every line of its output.
    await page.getByRole('button', { name: 'Copy all output' }).click();
    // A string, not a function: these specs are typed without the DOM.
    const copied = String(await page.evaluate('navigator.clipboard.readText()'));
    const copiedLines = copied.split('\n');
    expect(copiedLines[0]).toBe(expected.command);
    expect(copiedLines[1]).toBe(expected.first);
    expect(copiedLines.at(-1)).toBe(expected.last);
  });

  test('the tabs of the panel read in the type of the side bar, each on one line', async ({
    page,
  }) => {
    await sessionInFolder(page, suite, output.user, opened);
    await showOutput(page);

    const header = await page
      .getByRole('button', { name: 'Timeline', exact: true })
      .evaluate((element) => element.ownerDocument.defaultView?.getComputedStyle(element).fontSize);

    for (const name of ['Terminal', 'Output']) {
      const tab = page.getByRole('tab', { name, exact: true });
      await expect(tab).toHaveCSS('font-size', header ?? '');
      await expect(tab).toHaveCSS('white-space', 'nowrap');
    }
  });
});
