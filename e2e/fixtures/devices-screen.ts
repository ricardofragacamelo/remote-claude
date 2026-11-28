import { randomUUID } from 'node:crypto';

import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { Envelope } from '@remote-claude/contracts';

import { callApi } from './api';
import { connectedPhone } from './devices';
import type { Phone } from './devices';
import {
  attachFrom,
  closeSession,
  connected,
  permissionAsked,
  prompt,
  startSession,
} from './live-session';
import type { LiveSessionContext } from './live-session';
import type { AuthenticatedUser } from './auth';

/**
 * The devices screen (plan 17), from the outside: its address, its rows, and what the backend
 * keeps of what was done on it. Shared by the specs of the screen and of its test notification, so
 * both find a row and read the trail the same way.
 */

/**
 * A name no other spec of the run uses — the list is the user's, and every spec of the run adds to
 * it. Letters first: the router reads a search value that parses as JSON as that value.
 */
export function uniqueName(label: string): string {
  return `${label}-${randomUUID().slice(0, 8)}`;
}

/**
 * `/devices` with its search, as the screen writes it: the state and the order always there — the
 * router adds the defaults of the two to an address that leaves them out —, then the rest.
 */
export function devicesAddress(search: Readonly<Record<string, string | boolean>>): string {
  const query = Object.entries({ status: 'active', sort: 'lastSeen', ...search })
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');

  return `/devices?${query}`;
}

/** Every row of the list, whichever way it is drawn — table rows from `md`, cards below. */
export function rows(page: Page): Locator {
  return page.locator('table[data-device-list] > tbody > tr, ul[data-device-list] > li');
}

/** The row of the device named `name`. */
export function rowOf(page: Page, name: string): Locator {
  return rows(page).filter({ has: page.getByRole('button', { name, exact: true }) });
}

/** One fact of the account trail. */
export interface TrailEvent {
  readonly kind: string;
  readonly subjectId: string;
  readonly details: Readonly<Record<string, unknown>>;
}

/** The facts of the trail whose kind starts with `kind`, about `deviceId`, newest first. */
export async function trailOf(
  user: AuthenticatedUser,
  kind: string,
  deviceId: string,
): Promise<readonly TrailEvent[]> {
  const response = await callApi(user, `/audit-events?kind=${kind}&limit=100`);
  expect(response.status).toBe(200);
  const page = (await response.json()) as { events: TrailEvent[] };
  return page.events.filter((event) => event.subjectId === deviceId);
}

/** The state the backend gives a device now. */
export async function statusOf(user: AuthenticatedUser, deviceId: string): Promise<string> {
  const response = await callApi(user, `/devices/${deviceId}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { status: string }).status;
}

/**
 * A turn that asks for permission, answered **by `phone`** — a session opened from the browser, the
 * phone attached to it from the start, as in the plan 02 scenarios. Answers the session, once the
 * browser saw the answer come from a phone and the session is closed again.
 *
 * @param fixture the recorded turn that asks for permission
 */
export async function answeredFromThePhone(
  context: LiveSessionContext,
  phone: Phone,
  fixture: string,
): Promise<string> {
  const web = await connected(context.user);
  const sessionId = await startSession(web, context.workspace);
  const mobile = await connectedPhone(context.user, phone);
  await attachFrom(mobile, sessionId, 0);
  prompt(web, sessionId, fixture);

  const request = await permissionAsked(mobile);
  const requestId = String((request.payload as { requestId: string }).requestId);
  mobile.respond(request, { requestId, decision: 'allow', scope: 'once' });

  const resolved = await web.waitFor(
    (frame: Envelope) =>
      frame.type === 'permission.resolved' &&
      (frame.payload as { requestId?: string }).requestId === requestId,
  );
  expect(resolved.payload).toMatchObject({ decision: 'allow', resolvedFrom: 'mobile' });

  await web.waitFor((frame) => frame.type === 'turn.completed', 30_000);
  mobile.close();
  await closeSession(web, sessionId);
  return sessionId;
}
