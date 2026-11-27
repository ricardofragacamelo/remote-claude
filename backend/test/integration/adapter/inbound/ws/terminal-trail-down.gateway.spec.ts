import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { AUDIT_EVENT_REPOSITORY } from '@application/audit';
import { TerminalRegistry } from '@application/terminal';
import { DrizzleAuditEventRepository } from '@adapter/outbound/persistence/audit/drizzle-audit-event.repository';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { SwitchableAuditEvents } from '../../../../support/fakes/switchable-audit-events';
import { terminalTrail } from '../../../../support/app/terminal-trail';

async function until(socket: TestSocket, type: string, limit = 400): Promise<Envelope> {
  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    if (frame.type === type) {
      return frame;
    }
  }
  throw new Error(`no ${type}`);
}

/**
 * The terminal with its trail down — plan 12, B-12, D-03: without a trail nothing opens (S-101);
 * a trail that fails at the close never keeps a shell alive, and the failure is an `error` line in
 * the log (S-103).
 */
describe('a terminal whose trail is down — plan 12, B-12, D-03', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;
  let trail: SwitchableAuditEvents;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT], [], [SUBJECT]);
    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder.overrideProvider(AUDIT_EVENT_REPOSITORY).useFactory({
          inject: [PERSISTENCE_CONTEXT],
          factory: (context: PersistenceContext) =>
            new SwitchableAuditEvents(new DrizzleAuditEventRepository(context)),
        }),
      allowlist,
    );
    trail = harness.app.get(AUDIT_EVENT_REPOSITORY);
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  afterEach(() => {
    trail.failure = null;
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

  it('opens nothing when the trail cannot record the opening — S-101', async () => {
    const socket = await connect();
    trail.failure = new Error('database down');

    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const refusal = await until(socket, 'error');

    expect(refusal.payload).toMatchObject({ code: 'INTERNAL_ERROR' });
    expect(harness.app.get(TerminalRegistry).countTotal).toBe(0);
    expect(harness.log.withOp('terminal.pty.spawn')).toEqual([]);
  });

  it('ends the shell all the same when the trail cannot record the closing, and logs it — S-103', async () => {
    const socket = await connect();
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const terminalId = String((await until(socket, 'terminal.opened')).payload?.['terminalId']);
    trail.failure = new Error('database down');

    socket.send(commandFrame('terminal.close', { terminalId }));
    await until(socket, 'terminal.exited');

    const deadline = Date.now() + 5_000;
    while (harness.log.withOp('terminal.trail.closed').length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(harness.log.withOp('terminal.trail.closed')).toEqual([
      expect.objectContaining({ level: 'error', terminalId }),
    ]);
    expect(harness.log.withOp('terminal.pty.exit').length).toBeGreaterThan(0);
    trail.failure = null;
    expect((await terminalTrail(harness, terminalId)).map((row) => row.kind)).toEqual([
      'terminal.opened',
    ]);
  });
});
