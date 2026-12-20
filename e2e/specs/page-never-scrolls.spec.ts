import { type Browser, type Page, expect, test } from '@playwright/test';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { callApi } from '../fixtures/api';
import { openSignedIn, signIn } from '../fixtures/auth';
import { environment } from '../fixtures/environment';
import {
  openEveryAccordion,
  scrollsTheWholePage,
  tallerThanThePage,
} from '../fixtures/page-checks';
import {
  compareVersions,
  createWorkflow,
  forgetWorkflows,
  said,
  saveVersion,
  startRun,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * The page never scrolls (web/03 · A página nunca rola): every screen of the navigation and every
 * section of Settings, with every accordion open — the state where a screen is tallest —, on a
 * desktop and on a phone. A screen scrolls in a box of its own; when the page scrolls too, a second
 * scrollbar shows up, and the reason is almost always an element positioned outside the box that
 * scrolls. The failure names what reached past the bottom.
 */
const pages = scenario('page-never-scrolls');
const expected = pages.expect as {
  phoneViewport: { width: number; height: number };
  paths: string[];
  editor: {
    show: string;
    versions: string;
    compare: string;
    compareAction: string;
    compareTitle: string;
    close: string;
    run: string;
    runForm: string;
    runConfirm: string;
    running: string;
    gantt: string;
  };
};

/** Fails the test when the page scrolls, naming [where] and what reached past the bottom. */
async function stillOnePage(page: Page, where: string): Promise<void> {
  expect(
    await scrollsTheWholePage(page),
    `${where}: ${(await tallerThanThePage(page)).join('\n')}`,
  ).toBe(false);
}

/**
 * The views of plan 42 no fixed path reaches (D-16, S-139): the editor with two versions compared,
 * in the mode Run, and the timeline of a run — over a workflow seeded for the visit, its second
 * version on and run once, and forgotten after it.
 */
async function editorViews(page: Page, browser: Browser): Promise<void> {
  const user = await signIn(browser, pages.user);
  // A name of its own: the runs stay after the workflow is forgotten, and the runs of another
  // suite are found by the name of theirs.
  const text = workflowText('say-hello').replace('name: Say hello', 'name: Never scrolls');
  const workflow = await createWorkflow(user, text);
  const saved = await saveVersion(user, workflow.id, text.replace('Hello', 'Hello again'), 1);
  expect(saved.status).toBe(200);
  const second = (await saved.json()) as WorkflowDetailPayload;
  const activated = await callApi(user, `/workflows/${workflow.id}/activation`, {
    method: 'POST',
    body: { version: 2, contentHash: second.latest.head.contentHash },
  });
  expect(activated.status).toBe(200);
  const runId = await startRun(user, workflow.id);
  const names = expected.editor;
  try {
    await page.goto(`${environment.webUrl}/workflows/${workflow.id}/edit`);
    await page.locator('main').waitFor();
    await stillOnePage(page, 'the editor');

    await page
      .getByRole('group', { name: names.show })
      .getByRole('button', { name: names.versions })
      .click();
    const versions = page.getByRole('region', { name: names.versions });
    const compared = await compareVersions(page, versions, names, [1, 2]);
    await stillOnePage(page, 'the comparison of two versions');
    await compared.getByRole('button', { name: names.close }).click();

    await page.getByRole('button', { name: names.run, exact: true }).click();
    const form = page.getByRole('dialog', { name: said(names.runForm, { name: workflow.name }) });
    await form.getByRole('button', { name: names.runConfirm, exact: true }).click();
    await expect(page.getByRole('region', { name: names.running })).toBeVisible();
    await stillOnePage(page, 'the editor in the mode Run');

    await page.goto(`${environment.webUrl}/workflows/runs/${runId}`);
    await page.getByRole('tab', { name: names.gantt }).click();
    await expect(page.getByRole('tabpanel', { name: names.gantt })).toBeVisible();
    await stillOnePage(page, 'the timeline of a run');
  } finally {
    await forgetWorkflows(user);
  }
}

async function visitEvery(page: Page): Promise<void> {
  for (const path of expected.paths) {
    await page.goto(`${environment.webUrl}${path}`);
    await page.locator('main').waitFor();
    await page.waitForLoadState('networkidle');
    await openEveryAccordion(page);
    expect(
      await scrollsTheWholePage(page),
      `${path}: ${(await tallerThanThePage(page)).join('\n')}`,
    ).toBe(false);
  }
}

test(`${pages.id} — on a desktop`, async ({ page }) => {
  test.setTimeout(180_000);
  await openSignedIn(page, pages.user, '/');
  await visitEvery(page);
});

test(`${pages.id} — on a phone`, async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize(expected.phoneViewport);
  await openSignedIn(page, pages.user, '/');
  await visitEvery(page);
});

for (const [where, viewport] of [
  ['a desktop', null],
  ['a phone', expected.phoneViewport],
] as const) {
  test(`${pages.id} — the editor's views of plan 42, on ${where} (S-139)`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000);
    if (viewport !== null) {
      await page.setViewportSize(viewport);
    }
    await openSignedIn(page, pages.user, '/');
    await editorViews(page, browser);
  });
}
