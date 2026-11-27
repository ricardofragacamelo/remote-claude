import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import type { Envelope } from '@remote-claude/contracts';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** A second subject, also terminal-enabled, who never sees the other's terminals — S-79. */
const STRANGER = 'auth|stranger';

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
 * `GET /terminals?folder=` — the one HTTP route of the terminal module, against the real
 * application: the real guard, pipe, filter and allowlist (plan 12, F1 · B-10, S-79, S-80).
 */
describe('GET /terminals', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let root: string;
  let folderA: string;
  let folderB: string;
  let token: string;
  const open: TestSocket[] = [];
  const liveTerminals: { socket: TestSocket; terminalId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();

    const allowlist = writeTestAllowlist([SUBJECT, STRANGER], [], [SUBJECT, STRANGER]);
    root = allowlist.root;
    folderA = path.join(root, 'folder-a');
    folderB = path.join(root, 'folder-b');
    await mkdir(folderA);
    await mkdir(folderB);

    harness = await startTestApp(database.url, identity, undefined, allowlist);
    token = await identity.accessToken({ subject: SUBJECT, authTime: new Date() });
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

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const list = (folder: string, bearer: string = token) =>
    http().get('/terminals').query({ folder }).set('authorization', `Bearer ${bearer}`);

  async function connect(subject: string = SUBJECT): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject, authTime: new Date() }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await until(socket, 'connection.ready');

    return socket;
  }

  async function openTerminal(socket: TestSocket, folder: string): Promise<string> {
    socket.send(commandFrame('terminal.open', { folder, cols: 80, rows: 24 }));
    const opened = await until(socket, 'terminal.opened');
    const terminalId = String(opened.payload?.['terminalId']);
    liveTerminals.push({ socket, terminalId });

    return terminalId;
  }

  it("lists only the caller's own terminals of that folder, with enabled, step-up and limits — S-79", async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket, folderA);

    const inFolderA = await list(folderA);
    expect(inFolderA.status).toBe(200);
    expect(inFolderA.body.terminals).toHaveLength(1);
    expect(inFolderA.body.terminals[0]).toMatchObject({ terminalId, folder: folderA });
    expect(inFolderA.body.enabled).toBe(true);
    expect(inFolderA.body.stepUp.satisfiedUntil).toEqual(expect.any(String));
    expect(inFolderA.body.limits).toMatchObject({
      maxPerUser: expect.any(Number),
      maxConcurrent: expect.any(Number),
    });

    // Not from a different folder, and not for a stranger's own request either.
    expect((await list(folderB)).body.terminals).toEqual([]);
    const strangerToken = await identity.accessToken({ subject: STRANGER, authTime: new Date() });
    expect((await list(folderA, strangerToken)).body.terminals).toEqual([]);
  });

  it('answers a null satisfiedUntil for a token carrying no auth_time', async () => {
    const bare = await identity.accessToken({ subject: SUBJECT, authTime: null });

    const response = await list(folderA, bare);

    expect(response.status).toBe(200);
    expect(response.body.stepUp).toEqual({ satisfiedUntil: null });
  });

  it('answers 401 without a credential — S-80', async () => {
    const response = await http().get('/terminals').query({ folder: folderA });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('answers 400 INVALID_INPUT for a relative path — S-80', async () => {
    const response = await list('folder-a');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
  });

  it('answers 400 INVALID_INPUT for a climbing path — S-80', async () => {
    const response = await list(`${root}/../etc`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
  });

  it('answers 403 WORKSPACE_NOT_ALLOWED for a folder outside the allowlist — S-80', async () => {
    const response = await list('/etc');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('WORKSPACE_NOT_ALLOWED');
  });
});
