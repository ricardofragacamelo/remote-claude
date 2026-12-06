import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { RecordAuditEventUseCase } from '@application/audit';
import { UserId } from '@domain/auth';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** The live trail on the socket — plan 14, B-24, D-12. */
describe('following the trail on the socket', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
  });

  afterAll(async () => {
    for (const socket of open) {
      socket.close();
    }
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  async function connect(): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject: SUBJECT }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await socket.next();
    return socket;
  }

  async function until(socket: TestSocket, type: string): Promise<Envelope> {
    for (let taken = 0; taken < 50; taken += 1) {
      const frame = await socket.next();
      if (frame.type === type || frame.kind === 'error') {
        return frame;
      }
    }
    throw new Error(`no ${type}`);
  }

  let minted = 0;
  async function fact(userId: string): Promise<void> {
    minted += 1;
    await harness.app.get(RecordAuditEventUseCase).execute({
      userId: UserId.create(userId),
      kind: 'device.approved',
      subjectId: `d-${String(minted)}`,
      subjectLabel: 'Pixel 8',
      at: new Date(),
    });
  }

  it('announces the caller`s own lines only, and never their content — S-160', async () => {
    const socket = await connect();
    socket.send(commandFrame('audit.follow', {}));
    const ack = await until(socket, 'audit.following');
    expect(ack.payload).toMatchObject({
      followId: expect.any(String),
      head: expect.stringMatching(/^a\.\d+\.\d+$/),
    });

    await fact('auth|somebody-else');
    await fact(SUBJECT);
    const appended = await until(socket, 'audit.appended');

    expect(appended.payload?.['notices']).toEqual([
      { source: 'events', seq: expect.any(Number), change: 'new' },
    ]);
    expect(JSON.stringify(appended.payload)).not.toContain('Pixel 8');
    expect(appended.seq).toBe(1);
  });

  it('follows again from a head and sends what it missed, nothing twice — S-161', async () => {
    const first = await connect();
    first.send(commandFrame('audit.follow', {}));
    const { head } = (await until(first, 'audit.following')).payload as { head: string };
    first.close();

    await fact(SUBJECT);
    await fact(SUBJECT);
    const again = await connect();
    again.send(commandFrame('audit.follow', { after: head }));
    await until(again, 'audit.following');
    const appended = await until(again, 'audit.appended');

    expect((appended.payload?.['notices'] as unknown[]).length).toBe(2);
  });

  it('refuses a head that is not one, and a fifth follow on one connection', async () => {
    const socket = await connect();
    socket.send(commandFrame('audit.follow', { after: 'garbage' }));
    expect((await until(socket, 'audit.following')).payload?.['code']).toBe('INVALID_INPUT');

    for (let index = 0; index < 4; index += 1) {
      socket.send(commandFrame('audit.follow', {}));
      expect((await until(socket, 'audit.following')).type).toBe('audit.following');
    }
    socket.send(commandFrame('audit.follow', {}));
    expect((await until(socket, 'audit.following')).payload?.['code']).toBe('RATE_LIMITED');
  });

  it('unfollows, idempotently', async () => {
    const socket = await connect();
    socket.send(commandFrame('audit.follow', {}));
    const { followId } = (await until(socket, 'audit.following')).payload as { followId: string };

    socket.send(commandFrame('audit.unfollow', { followId }));
    expect((await until(socket, 'command.accepted')).type).toBe('command.accepted');
    socket.send(commandFrame('audit.unfollow', { followId }));
    expect((await until(socket, 'command.accepted')).type).toBe('command.accepted');
  });
});
