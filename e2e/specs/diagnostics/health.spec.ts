import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { openSignedIn, signIn } from '../../fixtures/auth';
import { failing, healthCard, healthReport, statusById } from '../../fixtures/diagnostics';
import type { Fault } from '../../fixtures/diagnostics';
import { workspaceFor } from '../../fixtures/live-session';
import { scenario } from '../../scenarios';
import type { ScenarioUser } from '../../scenarios';

/**
 * The health with its checks failing one at a time — plan 18, F5, B-34: each dependency made to
 * answer as gone by the scripted backend (never a container stopped), the right item in `fail` — or
 * in `warn`, for the push credential, which the product judges a warning since everything else works
 * without it — with the explanation and what to do, translated in `en` and in `pt-BR`, and the other
 * items as they were (S-121); and the round trip of the screen, end to end (S-122).
 */

const diagnostics = scenario('diagnostics');

/** How one locale says an item. */
interface Said {
  readonly title: string;
  readonly reason: string;
  readonly fix: string;
}

/** One dependency gone, and the item that has to say so. */
interface FaultCase {
  readonly fault: Fault;
  readonly item: string;
  readonly status: string;
  readonly en: Said;
  readonly 'pt-BR': Said;
}

const expected = diagnostics.expect as {
  nonOperator: ScenarioUser;
  faults: FaultCase[];
};

const context = workspaceFor(diagnostics.user);

/** The card of `said`, in the state the fault puts it in, with its explanation and what to do. */
async function sayingSo(page: Page, said: Said, status: string, whatToDo: string): Promise<void> {
  const card = healthCard(page, said.title);
  await expect(card).toHaveAttribute('data-status', status);
  await expect(card).toContainText(said.reason);
  await expect(card).toContainText(`${whatToDo} ${said.fix}`);
}

test.describe('the checks failing one by one — plan 18, B-34', () => {
  test.afterEach(async () => {
    await failing([]);
  });

  test('18·S-121 — each dependency gone in turn: its item says so, translated, and the others stay as they were', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    const items = expected.faults.map((each) => each.item);
    const baseline = statusById((await healthReport(context().user)).items);
    for (const item of items) {
      expect(baseline.get(item), item).toBeDefined();
    }

    await openSignedIn(page, diagnostics.user, '/diagnostics/health');
    const portuguese = await browser.newContext({ locale: 'pt-BR' });
    const ptPage = await portuguese.newPage();
    await openSignedIn(ptPage, diagnostics.user, '/diagnostics/health', undefined, 'Entrar');

    try {
      for (const each of expected.faults) {
        await failing([each.fault]);

        // Checked again from the screen: the item of that dependency, and only it, changes.
        await page.getByRole('button', { name: 'Check again' }).click();
        await sayingSo(page, each.en, each.status, 'What to do:');

        const report = statusById((await healthReport(context().user)).items);
        expect(report.get(each.item), each.fault).toBe(each.status);
        for (const other of items.filter((item) => item !== each.item)) {
          expect(report.get(other), `${other} while ${each.fault} is gone`).toBe(
            baseline.get(other),
          );
        }

        // The same report, in Portuguese.
        await ptPage.reload();
        await sayingSo(ptPage, each['pt-BR'], each.status, 'O que fazer:');
      }

      // Every dependency back: the five items as they were — and somebody who does not operate
      // reads the same states.
      await failing([]);
      const other = await signIn(browser, expected.nonOperator);
      const after = statusById((await healthReport(other, true)).items);
      for (const item of items) {
        expect(after.get(item), item).toBe(baseline.get(item));
      }
    } finally {
      await portuguese.close();
    }
  });
});

test.describe('the round trip — plan 18, B-34', () => {
  test('18·S-122 — the ping from the health screen comes back through every layer, timed', async ({
    page,
  }) => {
    await openSignedIn(page, diagnostics.user, '/diagnostics/health');

    await page.getByRole('button', { name: 'Send ping' }).click();

    const trips = page.getByRole('list', { name: 'Round trips' });
    await expect(trips.getByRole('listitem').first()).toContainText(/\d+ ms there and back/);
    await expect(trips.getByRole('listitem').first()).toContainText(/Pong \d+ at /);
  });
});
