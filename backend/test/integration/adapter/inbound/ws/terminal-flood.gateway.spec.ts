import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** How much output counts as a flood — far past one frame, and past the high mark of D-05. */
const FLOOD_BYTES = 2 * 1_048_576;

/**
 * A flood of output on the same connection that carries a session — plan 12, B-08, D-05: `yes`
 * floods the terminal, the connection stays up (S-56), and a session's event sent in the middle of
 * the flood still arrives (S-57).
 */
describe('a terminal flooding its connection — plan 12, B-08, D-05', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT], [], [SUBJECT]);
    harness = await startTestApp(database.url, identity, undefined, allowlist);
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  /** Reads until `found(frame)`, counting the terminal's output bytes on the way. */
  async function readUntil(
    socket: TestSocket,
    found: (frame: Envelope) => boolean,
    limit = 20_000,
  ): Promise<{ frame: Envelope; outputBytes: number }> {
    let outputBytes = 0;
    for (let taken = 0; taken < limit; taken += 1) {
      const frame = await socket.next();
      if (frame.type === 'terminal.output') {
        outputBytes += String(frame.payload?.['data']).length;
      }
      if (found(frame)) {
        return { frame, outputBytes };
      }
    }
    throw new Error('not found within the limit');
  }

  it('keeps the connection, and a session event still arrives in the middle of the flood — S-56, S-57', async () => {
    const socket = await TestSocket.open(harness.url);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject: SUBJECT, authTime: new Date() }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await readUntil(socket, (frame) => frame.type === 'connection.ready');
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const opened = await readUntil(socket, (frame) => frame.type === 'terminal.opened');
    const terminalId = String(opened.frame.payload?.['terminalId']);

    socket.send(commandFrame('terminal.input', { terminalId, data: 'yes flood-line\n' }));
    let seen = 0;
    const flood = await readUntil(socket, (frame) => {
      seen += frame.type === 'terminal.output' ? String(frame.payload?.['data']).length : 0;
      return seen >= FLOOD_BYTES;
    });
    expect(flood.outputBytes).toBeGreaterThanOrEqual(FLOOD_BYTES);

    // A session's event, asked for in the middle of the flood (S-57).
    const askedAt = Date.now();
    socket.send(commandFrame('diag.ping', { nonce: 'mid-flood' }));
    const pong = await readUntil(socket, (frame) => frame.type === 'diag.pong', 200_000);
    expect(pong.frame.payload).toMatchObject({ nonce: 'mid-flood' });
    expect(Date.now() - askedAt).toBeLessThan(10_000);

    // The flood stops at Ctrl-C, and the same terminal answers again (S-56).
    socket.send(commandFrame('terminal.input', { terminalId, data: '\u0003' }));
    socket.send(commandFrame('terminal.input', { terminalId, data: 'echo after-$((6*7))\n' }));
    let tail = '';
    await readUntil(
      socket,
      (frame) => {
        if (frame.type === 'terminal.output') {
          tail = (tail + String(frame.payload?.['data'])).slice(-4_096);
        }
        return tail.includes('after-42');
      },
      500_000,
    );

    expect(socket.isOpen).toBe(true);
    socket.send(commandFrame('terminal.close', { terminalId }));
    socket.close();
  }, 60_000);
});
