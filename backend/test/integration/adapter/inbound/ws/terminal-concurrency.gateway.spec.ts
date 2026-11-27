import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { TerminalRegistry } from '@application/terminal';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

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
 * Two openings racing for the installation's one slot — plan 12, D-06, F1 · B-09/B-10, S-76.
 *
 * `RC_TERMINAL_MAX_CONCURRENT=1`: whichever `terminal.open` the single-threaded gateway happens to
 * process first reserves the only slot (`TerminalRegistry.reserve`, synchronously, before the
 * spawn); the other is refused `TERMINAL_LIMIT_REACHED` before any second shell is ever spawned —
 * never limit + 1 live processes.
 */
describe('two terminals racing for one slot — plan 12, D-06, S-76', () => {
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
      RC_TERMINAL_MAX_CONCURRENT: '1',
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

  it('lets exactly one of two racing opens through, never limit + 1 live terminals — S-76', async () => {
    const [first, second] = await Promise.all([connect(), connect()]);

    first.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    second.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));

    const answers = await Promise.all(
      [first, second].map(async (socket) => {
        const frame = await socket.next();
        if (frame.kind === 'error') {
          return String(frame.payload?.['code']);
        }

        liveTerminals.push({ socket, terminalId: String(frame.payload?.['terminalId']) });
        return 'opened';
      }),
    );

    expect(answers.sort()).toEqual(['TERMINAL_LIMIT_REACHED', 'opened']);
    expect(harness.app.get(TerminalRegistry).countTotal).toBe(1);
  });
});
