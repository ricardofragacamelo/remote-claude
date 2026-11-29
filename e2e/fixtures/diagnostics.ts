import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { callApi } from './api';
import type { AuthenticatedUser } from './auth';
import { environment } from './environment';

/**
 * Logs and health, from the outside — plan 18, F5.
 *
 * The knobs are the scripted backend's own door (`backend/test/e2e/diagnostics-door.ts`): a burst
 * of log through the product's logger, and a dependency of the health made to answer as gone. Every
 * other step goes through a door of the product — the screens, the HTTP API, the socket.
 */

/** The door of the scripted backend — never part of the product's own entry point. */
const DOOR = `${environment.backendUrl}/e2e/diagnostics`;

/** The dependencies the scripted backend can make answer as gone, one at a time (B-34). */
export type Fault = 'database' | 'allowlist' | 'agent' | 'push' | 'identity';

/** Makes exactly `faults` answer as gone — `[]` brings every one of them back. */
export async function failing(faults: readonly Fault[]): Promise<void> {
  const response = await fetch(`${DOOR}/health-faults`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ failing: faults }),
  });

  expect(response.status, await response.text()).toBe(200);
}

/** What one burst writes: `fillerLines` wide `debug` lines, then `lines` numbered `info` ones. */
export interface Burst {
  readonly tag: string;
  readonly lines: number;
  readonly fillerLines: number;
  readonly fillerBytes: number;
}

/** Writes a burst through the backend's own logger, synchronously, and answers once it is written. */
export async function logBurst(burst: Burst): Promise<void> {
  const response = await fetch(`${DOOR}/log-burst`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(burst),
  });

  expect(response.status, await response.text()).toBe(201);
}

/** The message of the `index`-th numbered line of a burst — the text the screen shows. */
export function burstLine(burst: Burst, index: number): string {
  return `e2e burst ${burst.tag} line ${String(index)} of ${String(burst.lines)}`;
}

/** A tag no other run of the suite has written — what a spec searches for to read only its own. */
export function uniqueTag(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

/** The address of the logs screen with these filters — the search of the address is the filter. */
export function logsAddress(search: Readonly<Record<string, string>>): string {
  const query = new URLSearchParams(search).toString();
  return query === '' ? '/diagnostics/logs' : `/diagnostics/logs?${query}`;
}

/** The list of the backend's lines on the logs screen. */
export function logList(page: Page): Locator {
  return page.getByRole('list', { name: 'Lines of the backend’s log' });
}

/** The lines of the list drawn now — a divider is not one. */
export function logLines(page: Page): Locator {
  return logList(page).locator('[data-log-row]');
}

/**
 * Scrolls the list to its first row — what the follow drew at the start, its divider among it. The
 * list draws only what is on screen, so a row far above is not in the page until it is scrolled to.
 */
export async function toTheTop(page: Page): Promise<void> {
  await logList(page).evaluate((list) => {
    const scroller = list.parentElement;
    if (scroller !== null) {
      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
    }
  });
}

/**
 * Opens the chain of the first line whose trace button is named `name`, and answers the drawer once
 * its operations are drawn.
 */
export async function openChain(page: Page, name: string | RegExp): Promise<Locator> {
  await logList(page).getByRole('button', { name }).first().click();
  const drawer = page.getByRole('dialog', { name: 'The chain of a trace' });
  await expect(drawer.getByRole('list', { name: 'Operations of the chain' })).toBeVisible();
  return drawer;
}

/** One check of the health screen, by the title it shows. */
export function healthCard(page: Page, title: string): Locator {
  return page
    .locator('li[data-status]')
    .filter({ has: page.getByRole('heading', { name: title, exact: true, level: 3 }) });
}

/** One item of the report, as the suite reads it. */
export interface ReportItem {
  readonly id: string;
  readonly status: string;
  readonly messageKey: string;
  readonly fixKey?: string;
}

/** The report of the health as `user` gets it — the last run of 30 s, or a fresh one with `run`. */
export async function healthReport(
  user: AuthenticatedUser,
  run = false,
): Promise<{ readonly status: string; readonly items: readonly ReportItem[] }> {
  const response = await callApi(
    user,
    run ? '/diagnostics/health/run' : '/diagnostics/health',
    run ? { method: 'POST', body: {} } : {},
  );

  expect(response.status).toBe(200);
  return (await response.json()) as { status: string; items: ReportItem[] };
}

/** The status of each item of a report, by id. */
export function statusById(items: readonly ReportItem[]): ReadonlyMap<string, string> {
  return new Map(items.map((item) => [item.id, item.status]));
}

/** One change of the backend's level, as the trail keeps it. */
export interface LevelChange {
  readonly at: string;
  readonly details: { readonly from?: string; readonly to?: string };
}

/** The changes of the backend's level `user` made since `since`, oldest first. */
export async function levelChangesSince(
  user: AuthenticatedUser,
  since: Date,
): Promise<LevelChange[]> {
  const response = await callApi(user, '/audit-events?kind=diagnostics.logLevelChanged&limit=50');
  expect(response.status).toBe(200);
  const { events } = (await response.json()) as { events: LevelChange[] };

  return events
    .filter((event) => Date.parse(event.at) >= since.getTime())
    .sort((one, other) => Date.parse(one.at) - Date.parse(other.at));
}

/** Puts the backend's level back to its configured one — a spec that raised it never leaves it so. */
export async function backToTheConfiguredLevel(user: AuthenticatedUser): Promise<void> {
  const response = await callApi(user, '/diagnostics/log-level', { method: 'DELETE' });
  expect(response.status).toBe(200);
}

/** One call of the API under a trace the caller chose — what the backend writes every line of it under. */
export async function tracedCall(
  user: AuthenticatedUser,
  route: string,
  traceId: string,
): Promise<void> {
  const response = await fetch(`${environment.backendUrl}${route}`, {
    headers: { authorization: `Bearer ${user.accessToken}`, 'x-trace-id': traceId },
  });

  expect(response.status).toBe(200);
}

/** The text of a file a download saved. */
export async function downloaded(page: Page, click: () => Promise<void>): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  const saved = await download.path();

  return fs.readFileSync(saved, 'utf8');
}

/** A folder of this spec's own under `workspace` — {@link discard} takes it away. */
export function ownFolder(workspace: string, prefix: string): string {
  return fs.mkdtempSync(path.join(fs.realpathSync(workspace), `${prefix}-`));
}

/** Takes a folder of {@link ownFolder} away, with whatever a session left in it. */
export function discard(folder: string): void {
  fs.rmSync(folder, { recursive: true, force: true });
}
