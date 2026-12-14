import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { parse } from 'yaml';

import { openSignedIn } from '../fixtures/auth';
import { workbenchSuite } from '../fixtures/folder-tree';
import { callApi } from '../fixtures/api';
import {
  activeWorkflow,
  said,
  withNoWorkflows,
  onlyRunOnce,
  runsOf,
  startRun,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 33 through the browser (B-29): a run of the scripted engine exported as its text, its package
 * and its report; two exported at once and, past the ceiling the stack lowers to two, the suggestion
 * and no download; the packages of `e2e/fixtures/workflow-runs/` (written by
 * `scripts/workflow-run-fixtures.mjs`) imported — previewed, confirmed, read-only, seen by another
 * tab, refused twice, refused by each rule — and both facts in the trail.
 *
 * Serial: the imports of one test are what the next one finds already here.
 */
test.describe.configure({ mode: 'serial' });

const exchange = scenario('workflow-run-exchange');
const expected = exchange.expect as {
  runsScreen: string;
  runScreen: string;
  runsCaption: string;
  runsEmpty: string;
  openExport: string;
  exportTitle: string;
  export: string;
  formats: { yaml: string; bundle: string; md: string };
  select: string;
  exportSelected: string;
  tooMany: string;
  import: string;
  importTitle: string;
  importFile: string;
  preview: string;
  confirm: string;
  packages: string;
  openImported: string;
  alreadyHere: string;
  openExisting: string;
  badge: string;
  wasInCourse: string;
  openAtOrigin: string;
  decisionsTab: string;
  controls: string[];
  rejected: string;
  unsupported: string;
  rules: Record<string, string>;
  trail: { exported: string; imported: string };
};

const FIXTURES = path.join(import.meta.dirname, '..', 'fixtures', 'workflow-runs');

/** The rule each hostile package of the fixtures breaks — as `scripts/lib/workflow-run-fixtures.mjs` says. */
const HOSTILE: Readonly<Record<string, string>> = {
  'hostile-parent.zip': 'parentPath',
  'hostile-absolute.zip': 'absolutePath',
  'hostile-symlink.zip': 'symlink',
  'hostile-outside.zip': 'outsideLayout',
  'hostile-ratio.zip': 'compressionRatio',
};

const suite = workbenchSuite(exchange.user);

withNoWorkflows(suite.user);

/** A run of the smallest example, ended. */
async function aFinishedRun(): Promise<string> {
  const workflow = await activeWorkflow(suite.user(), workflowText('say-hello'));
  const runId = await startRun(suite.user(), workflow.id);
  await onlyRunOnce(suite.user(), workflow.id, 'succeeded');
  return runId;
}

/**
 * The entries of a zip on disk, name to bytes — read through its central directory, where a streamed
 * entry's sizes are written whole.
 */
function entriesOf(bytes: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = bytes.readUInt32LE(end + 16);
  for (let index = 0; index < bytes.readUInt16LE(end + 10); index += 1) {
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const name = bytes.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    const local = bytes.readUInt32LE(at + 42);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const body = bytes.subarray(start, start + size);
    entries.set(name, method === 8 ? inflateRawSync(body) : body);
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return entries;
}

/** The panel of [runId], signed in. */
async function theRun(page: Page, runId: string): Promise<void> {
  await openSignedIn(page, exchange.user, `/workflows/runs/${runId}`);
  await expect(page.getByRole('heading', { level: 1, name: expected.runScreen })).toBeVisible();
}

/** The run exported from its panel as [format], saved: its bytes. */
async function exportedAs(page: Page, format: string, file: string): Promise<Buffer> {
  await page.getByRole('button', { name: expected.openExport, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: expected.exportTitle });
  await dialog.getByLabel(format).check();
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: expected.export, exact: true }).click();
  const download = await downloading;
  await download.saveAs(file);
  await dialog.press('Escape');
  return fs.readFileSync(file);
}

/** The runs screen, signed in, its list on screen. */
async function theRuns(page: Page): Promise<void> {
  await openSignedIn(page, exchange.user, '/workflows/runs');
  await expect(page.getByRole('heading', { level: 1, name: expected.runsScreen })).toBeVisible();
}

/** The import dialog, [file] chosen and previewed. */
async function importPreviewed(page: Page, file: string): Promise<Locator> {
  await page.getByRole('button', { name: expected.import, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: expected.importTitle });
  await dialog.getByLabel(expected.importFile).setInputFiles(path.join(FIXTURES, file));
  await dialog.getByRole('button', { name: expected.preview, exact: true }).click();
  return dialog;
}

test(`${exchange.id} — a run exported as its text, its package and its report (S-143)`, async ({
  page,
}, testInfo) => {
  const runId = await aFinishedRun();
  await theRun(page, runId);

  const text = (
    await exportedAs(page, expected.formats.yaml, testInfo.outputPath('run.run.yaml'))
  ).toString('utf8');
  const bundle = entriesOf(
    await exportedAs(page, expected.formats.bundle, testInfo.outputPath('run.zip')),
  );
  const report = (
    await exportedAs(page, expected.formats.md, testInfo.outputPath('run.md'))
  ).toString('utf8');

  expect((parse(text) as { id: string; format: string }).id).toBe(runId);
  expect([...bundle.keys()]).toEqual(['run.yaml', 'workflow.yaml']);
  expect(bundle.get('workflow.yaml')?.toString('utf8')).toBe(workflowText('say-hello'));
  expect(report).toContain('# ');
  expect(report).toContain('Say hello');
});

test(`${exchange.id} — two runs exported together; past the ceiling, the suggestion and no download (S-144)`, async ({
  page,
}) => {
  const workflow = await activeWorkflow(suite.user(), workflowText('say-hello'));
  for (let index = 1; index <= 3; index += 1) {
    // One at a time: the example skips a run asked for while another is in course.
    await startRun(suite.user(), workflow.id);
    await expect
      .poll(
        async () =>
          (await runsOf(suite.user(), workflow.id)).filter((run) => run.status === 'succeeded')
            .length,
        {
          timeout: 30_000,
        },
      )
      .toBe(index);
  }
  await theRuns(page);
  const list = page.getByRole('list', { name: expected.runsCaption });
  const boxes = list.getByRole('checkbox', { name: said(expected.select, { name: 'Say hello' }) });
  // The runs of an earlier test stay — forgetting a workflow keeps its history; any three will do.
  await expect.poll(() => boxes.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(3);

  await boxes.nth(0).check();
  await boxes.nth(1).check();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: said(expected.exportSelected, { count: 2 }) }).click();
  expect((await downloading).suggestedFilename()).toBe('workflow-runs.zip');

  await boxes.nth(2).check();
  let downloaded = false;
  page.on('download', () => {
    downloaded = true;
  });
  await page.getByRole('button', { name: said(expected.exportSelected, { count: 3 }) }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Select fewer' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: said(expected.exportSelected, { count: 3 }) }),
  ).toBeDisabled();
  expect(downloaded).toBe(false);
});

test(`${exchange.id} — a package of another installation imported, read-only, seen by another tab (S-145, S-146)`, async ({
  page,
}) => {
  await theRuns(page);
  // Another browser, signed in on its own — a second tab of the same one shares the sign-in.
  const elsewhere = await page.context().browser()?.newContext();
  if (elsewhere === undefined) {
    throw new Error('the browser of the test is not there');
  }

  try {
    const other = await elsewhere.newPage();
    await theRuns(other);
    // Counted, not found: a suite before this one may have imported a run of its own (plan 36, S-159).
    const imported = other
      .getByRole('list', { name: expected.runsCaption })
      .getByText(expected.badge, { exact: true });
    await expect(
      other
        .getByRole('list', { name: expected.runsCaption })
        .or(other.getByText(expected.runsEmpty, { exact: true })),
    ).toBeVisible();
    const before = await imported.count();

    const dialog = await importPreviewed(page, 'imported-run.zip');
    await expect(dialog.getByRole('list', { name: expected.packages })).toContainText(
      'Revisao importada',
    );
    await dialog.getByRole('button', { name: expected.confirm, exact: true }).click();
    await dialog.getByRole('button', { name: expected.openImported }).click();

    await expect(page.getByRole('heading', { level: 1, name: expected.runScreen })).toBeVisible();
    await expect(page.getByText(expected.badge, { exact: true })).toBeVisible();
    for (const name of expected.controls) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await expect(imported).toHaveCount(before + 1, { timeout: 15_000 });
  } finally {
    await elsewhere.close();
  }
});

test(`${exchange.id} — the same package again is said to be here, with the way to it (S-147)`, async ({
  page,
}) => {
  await theRuns(page);

  const dialog = await importPreviewed(page, 'imported-run.zip');
  await expect(dialog.getByText(expected.alreadyHere)).toBeVisible();
  await dialog.getByRole('button', { name: expected.openExisting }).click();

  await expect(page.getByRole('heading', { level: 1, name: expected.runScreen })).toBeVisible();
  await expect(page.getByText(expected.badge, { exact: true })).toBeVisible();
});

test(`${exchange.id} — each hostile package refused by its rule, and the list unchanged (S-148)`, async ({
  page,
}) => {
  await theRuns(page);
  const list = page.getByRole('list', { name: expected.runsCaption });
  // S-145 left an imported run here: count only once the list has loaded.
  await expect(list.getByRole('listitem').first()).toBeVisible();
  const before = await list.getByRole('listitem').count();

  for (const [file, rule] of Object.entries(HOSTILE)) {
    const dialog = await importPreviewed(page, file);
    await expect(dialog.getByText(expected.rejected)).toBeVisible();
    await expect(
      dialog.getByText(
        new RegExp(
          (expected.rules[rule] ?? '')
            .replace('{{field}}', '.*')
            .replace(/[().]/g, (c) => (c === '.' ? '.' : `\\${c}`)),
        ),
      ),
    ).toBeVisible();
    await dialog.press('Escape');
  }
  const future = await importPreviewed(page, 'hostile-future.zip');
  await expect(
    future.getByText(said(expected.unsupported, { format: 'remote-claude/run@9' })),
  ).toBeVisible();
  await future.press('Escape');

  await expect(list.getByRole('listitem')).toHaveCount(before);
});

test(`${exchange.id} — a run exported in course comes in so, its decision open at the origin and out of the box (S-149)`, async ({
  page,
}) => {
  await theRuns(page);

  const dialog = await importPreviewed(page, 'in-course-run.zip');
  await dialog.getByRole('button', { name: expected.confirm, exact: true }).click();
  await dialog.getByRole('button', { name: expected.openImported }).click();

  await expect(page.getByText(expected.wasInCourse)).toBeVisible();
  await page.getByRole('tab', { name: expected.decisionsTab }).click();
  await expect(
    page.getByText(said(expected.openAtOrigin, { title: 'Seguir em frente?' })),
  ).toBeVisible();
  const box = await callApi(suite.user(), '/decisions?status=open');
  expect(await box.text()).not.toContain('Seguir em frente?');
});

test(`${exchange.id} — the trail shows the export and the import (S-150)`, async ({ page }) => {
  await openSignedIn(page, exchange.user, '/audit');

  const lead = (text: string) => text.split('{{')[0] ?? text;
  await expect(page.getByText(lead(expected.trail.exported)).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(lead(expected.trail.imported)).first()).toBeVisible();
});
