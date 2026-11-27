import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** Small enough to reach in a test, same shape as plan 05's own `limits.gateway.spec.ts`. */
const FRAMES_PER_SECOND = 5;
const FRAME_BYTES = 2_048;
const ATTACHED = 1;

async function until(socket: TestSocket, type: string, limit = 400): Promise<Envelope> {
  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    if (frame.type === type) {
      return frame;
    }
  }

  throw new Error(`no ${type} seen`);
}

/**
 * Terminal frames against the connection's own generic limits — plan 12, F1 · B-09, S-70, S-78.
 *
 * Both limits are enforced by the gateway itself (`app.gateway.ts`), before any handler runs, for
 * every frame type alike — nothing new for the terminal to implement. These scenarios exist to
 * prove the two things the plan calls out explicitly: a terminal frame is not special-cased out of
 * the byte ceiling (S-70), and it is not special-cased *into* the attached-sessions ceiling, which
 * exists for `session.*` only (S-78).
 */
describe('terminal frames and the connection limits — plan 12, S-70, S-78', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;
  const open: TestSocket[] = [];
  const liveTerminals: { socket: TestSocket; terminalId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT], [], [SUBJECT]);

    harness = await startTestApp(database.url, identity, undefined, allowlist, {
      RC_WS_MAX_FRAMES_PER_SECOND: String(FRAMES_PER_SECOND),
      RC_WS_MAX_FRAME_BYTES: String(FRAME_BYTES),
      RC_WS_MAX_ATTACHED_SESSIONS: String(ATTACHED),
      RC_TERMINAL_MAX_PER_USER: '20',
      RC_TERMINAL_MAX_CONCURRENT: '20',
    });
  });

  afterAll(async () => {
    for (const socket of open) {
      socket.close();
    }
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  afterEach(async () => {
    for (const { socket, terminalId } of liveTerminals.splice(0)) {
      if (socket.isOpen) {
        socket.send(commandFrame('terminal.close', { terminalId }));
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    open.splice(0).forEach((socket) => socket.close());
  });

  async function connect(): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject: SUBJECT, authTime: new Date() }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await until(socket, 'connection.ready');

    return socket;
  }

  async function openTerminal(socket: TestSocket): Promise<string> {
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const opened = await until(socket, 'terminal.opened');
    const terminalId = String(opened.payload?.['terminalId']);
    liveTerminals.push({ socket, terminalId });

    return terminalId;
  }

  it('refuses terminal.input over the announced frame size, and keeps the socket — S-70', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    socket.send(commandFrame('terminal.input', { terminalId, data: 'x'.repeat(FRAME_BYTES) }));
    const refusal = await socket.next();

    expect(refusal.payload).toMatchObject({ code: 'PAYLOAD_TOO_LARGE', httpEquivalent: 413 });
    expect(socket.isOpen).toBe(true);

    // The connection is still perfectly usable for a frame within the ceiling.
    socket.send(commandFrame('terminal.input', { terminalId, data: 'echo ok\n' }));
    await expect(until(socket, 'terminal.output')).resolves.toBeDefined();
  });

  it('counts terminal frames toward the frame rate — S-78', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    // Fired back to back, never awaited in between — exactly how the rate limiter's own suite
    // (`limits.gateway.spec.ts`, S-10) proves this for `session.*`; waiting for each round trip
    // would let real time pass between sends and never actually reach the ceiling.
    for (let sent = 0; sent < FRAMES_PER_SECOND + 2; sent += 1) {
      socket.send(commandFrame('terminal.input', { terminalId, data: 'a' }));
    }

    const refusal = await until(socket, 'error');

    expect(refusal.payload).toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'frames', limit: FRAMES_PER_SECOND },
    });
  });

  it('never counts terminal.open/attach toward maxAttachedSessions, unlike session.start — S-78', async () => {
    const socket = await connect();

    // The ceiling is one attached session — opening several terminals on the very same
    // connection must never be refused by that ceiling, because terminal.open/attach are not in
    // the gateway's `ATTACHING` set at all.
    const first = await openTerminal(socket);
    const second = await openTerminal(socket);

    expect(first).not.toBe(second);

    socket.send(commandFrame('terminal.attach', { terminalId: first }));
    const attached = await until(socket, 'terminal.attached');
    expect(attached.payload).toMatchObject({ terminalId: first });
  });
});
