import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { TERMINAL_BROADCASTER } from '@application/terminal';
import type { TerminalBroadcaster } from '@application/terminal';
import { TerminalId } from '@domain/terminal';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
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
 * `seq` of two terminals, and of a session, on the very same connection — plan 12, F1 · B-09, S-68.
 *
 * Every numbered stream of this connection owns its counter: `TerminalHub` keeps one
 * `Map<terminalId, seq>`, never shared across terminals and never touching a session's own
 * `NumberedStream`. Read straight from the broadcaster rather than from the first frame a client
 * happens to observe — a title-changed event can land before the first `terminal.output` and would
 * otherwise make "the first frame is seq 1" a coincidence of timing, not a proof of anything.
 */
describe('seq is independent per terminal, and from the session on the same connection — S-68', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;
  let socket: TestSocket;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT], [], [SUBJECT]);
    const scripted = scriptedSdk({ fixture: 'text-turn' });

    harness = await startTestApp(
      database.url,
      identity,
      (builder) => builder.overrideProvider(QUERY_FACTORY).useValue(scripted.createQuery),
      allowlist,
    );

    socket = await TestSocket.open(harness.url);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject: SUBJECT, authTime: new Date() }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await until(socket, 'connection.ready');
  });

  afterAll(async () => {
    socket.close();
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const broadcaster = (): TerminalBroadcaster => harness.app.get(TERMINAL_BROADCASTER);

  it('a second terminal keeps its own seq, independent of a first terminal and of a session', async () => {
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const openedA = await until(socket, 'terminal.opened');
    const terminalA = String(openedA.payload?.['terminalId']);

    // Drive terminal A's own seq well past 1, with several inputs of its own.
    for (let i = 0; i < 3; i += 1) {
      socket.send(
        commandFrame('terminal.input', { terminalId: terminalA, data: `echo a${String(i)}\n` }),
      );
      await until(socket, 'terminal.output');
    }
    const seqA = broadcaster().currentSeq(TerminalId.create(terminalA));
    expect(seqA).toBeGreaterThan(1);

    // A second terminal, opened only now — its own stream starts at 1 regardless of A's count.
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const openedB = await until(socket, 'terminal.opened');
    const terminalB = String(openedB.payload?.['terminalId']);

    socket.send(commandFrame('terminal.input', { terminalId: terminalB, data: 'echo b\n' }));
    // B's own first output — never A's: a prompt A redraws late can still be on the wire here.
    let firstOfB = await until(socket, 'terminal.output');
    while (firstOfB.payload?.['terminalId'] !== terminalB) {
      firstOfB = await until(socket, 'terminal.output');
    }

    expect(firstOfB.seq).toBe(1);
    // A's own count was never reset nor taken by B's traffic: it only ever moves forward.
    expect(broadcaster().currentSeq(TerminalId.create(terminalA))).toBeGreaterThanOrEqual(seqA);

    // A session on the same connection is numbered on yet another counter entirely — its own
    // first event is seq 1 too, exactly like `session-stream.spec.ts` already proves for a
    // session alone, regardless of both terminals' streams having moved on well past 1 by now.
    socket.send(commandFrame('session.start', { workspacePath: allowlist.root }));
    const started = await until(socket, 'session.started');
    const sessionId = String(started.payload?.['sessionId']);
    expect(started.seq).toBe(1);

    socket.send(commandFrame('terminal.close', { terminalId: terminalA }));
    socket.send(commandFrame('terminal.close', { terminalId: terminalB }));
    socket.send(commandFrame('session.close', { sessionId }));
  });
});
