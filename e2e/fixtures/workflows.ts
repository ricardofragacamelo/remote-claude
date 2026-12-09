import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type {
  WorkflowDetailPayload,
  WorkflowListPayload,
  WorkflowRun,
} from '@remote-claude/contracts';

import { callApi } from './api';
import type { AuthenticatedUser } from './auth';
import { environment } from './environment';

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

/** A string of a scenario with its `{{…}}` filled. */
export function said(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values[key]));
}
