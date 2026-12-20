import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type {
  WorkflowDetailPayload,
  WorkflowListPayload,
  WorkflowRun,
  WorkflowVersion,
} from '@remote-claude/contracts';

import { callApi } from './api';
import { openSignedIn } from './auth';
import type { AuthenticatedUser } from './auth';
import { environment } from './environment';
import type { ScenarioUser } from '../scenarios';

/**
 * The workflows of plan 32's suite (B-44): the examples in `workflows/`, and the doors of the API a
 * scenario goes through when what it proves is something else — saving, turning on and running a
 * workflow without its screen.
 *
 * The examples are the format as a person writes it (`remote-claude/workflow@1`); the one that
 * watches a folder names it as `__FOLDER__`, filled with the folder of the test. The agent behind
 * them is the scripted one: a prompt names the recording it replays (`[fixture:…]`), or a sequence of
 * them for a step that is retried or visited again (`[fixtures:first,then]`).
 */

const DIRECTORY = path.join(import.meta.dirname, 'workflows');

/** Where an example is on disk — what a person uploads. */
export function workflowFile(name: string): string {
  return path.join(DIRECTORY, `${name}.yaml`);
}

/** The text of an example, the folder it watches filled in when it watches one. */
export function workflowText(name: string, folder?: string): string {
  const text = fs.readFileSync(workflowFile(name), 'utf8');
  return folder === undefined ? text : text.replaceAll('__FOLDER__', folder);
}

/** A workflow saved through the API, and the hash of its latest version. */
export interface SavedWorkflow {
  readonly id: string;
  readonly name: string;
  readonly contentHash: string;
}

async function bodyOf<T>(response: Response, status: number): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as T;
}

function saved(detail: WorkflowDetailPayload): SavedWorkflow {
  return { id: detail.id, name: detail.name, contentHash: detail.latest.head.contentHash };
}

/** Saves [text] as a new workflow — version 1, inactive. */
export async function createWorkflow(
  user: AuthenticatedUser,
  text: string,
): Promise<SavedWorkflow> {
  const response = await callApi(user, '/workflows', { method: 'POST', body: { yaml: text } });
  return saved(await bodyOf<WorkflowDetailPayload>(response, 201));
}

/** The text of the last version saved of the workflow [id]. */
export async function latestSource(user: AuthenticatedUser, id: string): Promise<string> {
  const response = await callApi(user, `/workflows/${id}`);
  return (await bodyOf<WorkflowDetailPayload>(response, 200)).latest.source;
}

/**
 * The editor of the workflow [id] on [page]: signed in as [user] the first time, opened by its
 * address on a page [signedIn] already.
 */
export async function openWorkflowEditor(
  page: Page,
  user: ScenarioUser,
  id: string,
  signedIn = false,
): Promise<void> {
  const address = `/workflows/${id}/edit`;
  if (signedIn) {
    await page.goto(`${environment.webUrl}${address}`);
  } else {
    await openSignedIn(page, user, address);
  }
}

/** Saves [text] as a new workflow and turns version 1 on, as reviewed. */
export async function activeWorkflow(
  user: AuthenticatedUser,
  text: string,
): Promise<SavedWorkflow> {
  const workflow = await createWorkflow(user, text);
  const response = await callApi(user, `/workflows/${workflow.id}/activation`, {
    method: 'POST',
    body: { version: 1, contentHash: workflow.contentHash },
  });
  await bodyOf<WorkflowDetailPayload>(response, 200);
  return workflow;
}

/** Runs [workflowId] by hand with [inputs]: the run it started. */
export async function startRun(
  user: AuthenticatedUser,
  workflowId: string,
  inputs: Readonly<Record<string, unknown>> = {},
): Promise<string> {
  const response = await callApi(user, `/workflows/${workflowId}/runs`, {
    method: 'POST',
    body: { inputs },
  });
  const started = await bodyOf<{ runId: string | null }>(response, 202);
  expect(started.runId, 'a run started, not held').not.toBeNull();
  return String(started.runId);
}

/** One run, whole, as run@1. */
export async function readRun(user: AuthenticatedUser, runId: string): Promise<WorkflowRun> {
  return bodyOf<WorkflowRun>(await callApi(user, `/workflow-runs/${runId}`), 200);
}

/** The runs of [workflowId], newest first. */
export async function runsOf(
  user: AuthenticatedUser,
  workflowId: string,
): Promise<readonly { readonly id: string; readonly status: string }[]> {
  const response = await callApi(
    user,
    `/workflow-runs?${new URLSearchParams({ workflowId }).toString()}`,
  );
  return (await bodyOf<{ items: { id: string; status: string }[] }>(response, 200)).items;
}

/** The only run of [workflowId], once it is [status]. */
export async function onlyRunOnce(
  user: AuthenticatedUser,
  workflowId: string,
  status: string,
): Promise<WorkflowRun> {
  await expect
    .poll(async () => (await runsOf(user, workflowId)).map((run) => run.status), {
      timeout: 30_000,
    })
    .toEqual([status]);
  const [run] = await runsOf(user, workflowId);
  return readRun(user, String(run?.id));
}

/**
 * The next version of [workflowId], saved as an editor saves it — `If-Match` naming the version it
 * read. The answer as it came: `200`, or `412` with the version saved since and the diff.
 */
export function saveVersion(
  user: AuthenticatedUser,
  workflowId: string,
  text: string,
  read: number,
): Promise<Response> {
  return fetch(`${environment.backendUrl}/workflows/${workflowId}`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${user.accessToken}`,
      'content-type': 'application/json',
      'if-match': `"${String(read)}"`,
    },
    body: JSON.stringify({ yaml: text }),
  });
}

/** The version on of [workflowId] — `null` with none. */
export async function activeVersion(
  user: AuthenticatedUser,
  workflowId: string,
): Promise<number | null> {
  const detail = await bodyOf<WorkflowDetailPayload>(
    await callApi(user, `/workflows/${workflowId}`),
    200,
  );
  return detail.active?.version ?? null;
}

/** The text of version [number] of [workflowId], as saved. */
export async function versionText(
  user: AuthenticatedUser,
  workflowId: string,
  number: number,
): Promise<string> {
  const response = await callApi(user, `/workflows/${workflowId}/versions/${String(number)}`);
  return (await bodyOf<WorkflowVersion>(response, 200)).source;
}

/** The words of the comparison of two versions, as a scenario names them. */
export interface ComparisonWords {
  /** "Compare version {{number}}" — the check of a version. */
  readonly compare: string;
  /** "Compare v{{older}} and v{{newer}}" — the button. */
  readonly compareAction: string;
  /** "Version {{older}} against version {{newer}}" — the window. */
  readonly compareTitle: string;
}

/**
 * Versions [older] and [newer] checked in the list [versions] of the editor, and their comparison
 * opened (plan 42, B-19): the window it opens in.
 */
export async function compareVersions(
  page: Page,
  versions: Locator,
  words: ComparisonWords,
  [older, newer]: readonly [number, number],
): Promise<Locator> {
  for (const number of [older, newer]) {
    await versions.getByLabel(said(words.compare, { number })).check();
  }
  await versions.getByRole('button', { name: said(words.compareAction, { older, newer }) }).click();
  const compared = page.getByRole('dialog', { name: said(words.compareTitle, { older, newer }) });
  await expect(compared).toBeVisible();
  return compared;
}

/** The version numbers of [workflowId], newest first. */
export async function versionsOf(
  user: AuthenticatedUser,
  workflowId: string,
): Promise<readonly number[]> {
  const response = await callApi(user, `/workflows/${workflowId}/versions`);
  const body = await bodyOf<{ items: { number: number }[] }>(response, 200);
  return body.items.map((version) => version.number);
}

/**
 * Every workflow of [user] deleted, and the global switch off — each test starts with none. A
 * workflow left on would start runs in the tests after it; a switch left on would hold them.
 */
export async function forgetWorkflows(user: AuthenticatedUser): Promise<void> {
  const unpaused = await callApi(user, '/workflows/pause', {
    method: 'PUT',
    body: { paused: false },
  });
  expect(unpaused.status).toBe(200);

  const list = await bodyOf<WorkflowListPayload>(await callApi(user, '/workflows'), 200);
  for (const workflow of list.items) {
    const removed = await callApi(user, `/workflows/${workflow.id}`, { method: 'DELETE' });
    expect([204, 404]).toContain(removed.status);
  }
}

/**
 * Registers, on the spec that calls it, [forgetWorkflows] before and after each of its tests — the
 * workflows of one test never reach the next.
 */
export function withNoWorkflows(user: () => AuthenticatedUser): void {
  test.beforeEach(async () => {
    await forgetWorkflows(user());
  });
  test.afterEach(async () => {
    await forgetWorkflows(user());
  });
}

/** The row of the workflow named [name], in the list. */
export function workflowRow(page: Page, name: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
}

/** Runs [action] from the `⋯` of the row of the workflow named [name]. */
export async function fromTheRowMenu(page: Page, name: string, action: string): Promise<void> {
  await workflowRow(page, name)
    .getByRole('button', { name: `Actions of ${name}`, exact: true })
    .click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}

/** "New workflow", by one of its ways. */
export async function newWorkflowBy(page: Page, way: string): Promise<void> {
  await page.getByRole('button', { name: 'New workflow', exact: true }).click();
  await page.getByRole('menuitem', { name: way, exact: true }).click();
}

/** A string of a scenario with its `{{…}}` filled. */
export function said(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values[key]));
}
