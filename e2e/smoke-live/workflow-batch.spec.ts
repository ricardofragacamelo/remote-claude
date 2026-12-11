import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type { Browser } from '@playwright/test';
import type { WorkflowRun } from '@remote-claude/contracts';

import { unknownVariants } from '../fixtures/backend-log';
import { allowIn, chainedProject } from '../fixtures/chained-project';
import { openWorkspace } from '../fixtures/live-session';
import type { LiveSessionContext } from '../fixtures/live-session';
import { revokeQuietly } from '../fixtures/rules';
import {
  activeWorkflow,
  forgetWorkflows,
  readRun,
  startRun,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * Plan 34, B-40 — one batch of the chained work against the real agent (S-225, S-226).
 *
 * The hermetic suite replays recordings, so it never learns whether the model still cooperates with
 * the structured output a batch depends on (R-02): the handoff note a session answers, and the
 * diagnosis of a failure. This does, in a project made for the run — the one of the hermetic suite,
 * a git repository with a verification of its own — with a batch that writes one file.
 *
 * Not the words the model chose: that the note and the diagnosis came, valid, and that every message
 * of the turns mapped.
 */

const live = scenario('live-session');

/** A real batch and a real diagnosis take a few minutes at most. */
const A_RUN = 300_000;

let context: LiveSessionContext;
const rules: string[] = [];
const folders: string[] = [];

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  context = await openWorkspace(browser, live.user);
  await forgetWorkflows(context.user);
});

test.afterAll(async () => {
  for (const rule of rules) {
    await revokeQuietly(context.user, rule);
  }
  await forgetWorkflows(context.user);
  for (const folder of folders) {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

/** The project for one case, with the rules a batch needs — granted as a person does. */
async function project(name: string, planted: boolean): Promise<string> {
  const folder = chainedProject(
    path.join(context.workspace, `live-batch-${name}-${String(Date.now())}`),
  );
  folders.push(folder);
  if (planted) {
    // The verification fails while `routes.txt` exists and `answer.txt` does not hold 42.
    fs.writeFileSync(path.join(folder, 'routes.txt'), 'planted\n');
  }
  rules.push(await allowIn(context.user, folder, 'shell(node check.mjs)'));
  rules.push(await allowIn(context.user, folder, 'file.write(**)'));
  return folder;
}

/** Runs the batch in [folder] until it is [status]. */
async function batchIn(folder: string, status: string): Promise<WorkflowRun> {
  const workflow = await activeWorkflow(context.user, workflowText('live-batch', folder));
  const runId = await startRun(context.user, workflow.id);
  await expect
    .poll(async () => (await readRun(context.user, runId)).status, { timeout: A_RUN })
    .toBe(status);
  return readRun(context.user, runId);
}

test('34·S-225 — a batch against the real agent answers a valid note, and its verification passes', async () => {
  test.setTimeout(A_RUN + 60_000);
  const folder = await project('passes', false);

  const run = await batchIn(folder, 'succeeded');

  const item = run.items?.[0];
  expect(item?.status).toBe('done');
  expect(item?.handoff).toMatchObject({
    status: expect.stringMatching(/^(done|partial)$/),
    summary: expect.stringMatching(/\S/),
  });
  expect(item?.verification).toMatchObject({ passed: true, exitCode: 0 });
  expect(fs.readFileSync(path.join(folder, 'notes.txt'), 'utf8').trim()).toBe('notes done');
  expect(unknownVariants()).toEqual([]);
});

test('34·S-226 — a failure planted in the project is diagnosed by the real agent, valid and unrepaired', async () => {
  test.setTimeout(A_RUN + 60_000);
  const folder = await project('planted', true);

  const run = await batchIn(folder, 'failed');

  const diagnosed = run.steps.find((entry) => entry.step === 'diagnose');
  expect(diagnosed?.status).toBe('failed');
  // The schema held: a diagnosis that did not is no diagnosis at all (S-78).
  expect(diagnosed?.error?.diagnosis).toMatchObject({
    probableCause: expect.stringMatching(/\S/),
    evidence: expect.any(Array),
    confidence: expect.stringMatching(/^(high|medium|low)$/),
    guidance: expect.stringMatching(/\S/),
  });
  // Read only: the diagnosis changed nothing.
  expect(fs.readFileSync(path.join(folder, 'answer.txt'), 'utf8').trim()).toBe('41');
  expect(unknownVariants()).toEqual([]);
});
