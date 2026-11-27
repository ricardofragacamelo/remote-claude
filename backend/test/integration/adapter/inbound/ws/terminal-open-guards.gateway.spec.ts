import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** Has a root of their own, and no terminal. */
const NEIGHBOUR = 'auth|neighbour';

/** Older than the 60 s step-up window the test app configures. */
const STALE = (): Date => new Date(Date.now() - 120_000);

interface Layout {
  readonly allowlist: TestAllowlist;
  readonly mine: string;
  readonly theirs: string;
  readonly outside: string;
}

/**
 * Two roots — the subject's and a neighbour's — and, inside the subject's, a real directory, a link to
 * it, a link out of the root and a plain file: every way a folder can be refused (S-49…S-51).
 */
function writeLayout(): Layout {
  const directory = mkdtempSync(path.join(tmpdir(), 'rc-terminal-guards-'));
  const mine = path.join(directory, 'mine');
  const theirs = path.join(directory, 'theirs');
  const outside = path.join(directory, 'outside');
  for (const folder of [mine, theirs, outside, path.join(mine, 'real')]) {
    mkdirSync(folder, { recursive: true });
  }
  symlinkSync(path.join(mine, 'real'), path.join(mine, 'link'));
  symlinkSync(outside, path.join(mine, 'escape'));
  writeFileSync(path.join(mine, 'notes.txt'), 'x');

  const file = path.join(directory, 'allowlist.yaml');
  writeFileSync(
    file,
    `roots:\n  - path: ${mine}\n    label: Mine\n    users:\n      - ${SUBJECT}\n` +
      `  - path: ${theirs}\n    label: Theirs\n    users:\n      - ${NEIGHBOUR}\n` +
      `terminal:\n  users:\n    - ${SUBJECT}\n`,
    'utf8',
  );

  return { allowlist: { file, root: mine } as TestAllowlist, mine, theirs, outside };
}

async function until(socket: TestSocket, type: string, limit = 400): Promise<Envelope> {
  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    if (frame.type === type) {
      return frame;
    }
  }
  throw new Error(`no ${type}`);
}

/** The answer to the command just sent: its ack (any type) or its error. */
async function answer(socket: TestSocket, limit = 400): Promise<Envelope> {
  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    if (frame.kind === 'ack' || frame.kind === 'error') {
      return frame;
    }
  }
  throw new Error('no answer');
}

/**
 * Who may open a terminal, and where — over the real gateway: the origin (S-09, S-10), the step-up
 * and its renewal (S-19…S-21), the folder (S-49…S-51) and the profile (S-31, S-112, S-114). Plan 12,
 * B-02, B-03, B-06, B-08, B-14.
 */
describe('the guards of terminal.open — plan 12, F1', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let layout: Layout;
  let harness: TestApp;
  const open: TestSocket[] = [];
  const live: { socket: TestSocket; terminalId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    layout = writeLayout();
    harness = await startTestApp(database.url, identity, undefined, layout.allowlist);
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  afterEach(async () => {
    for (const { socket, terminalId } of live.splice(0)) {
      if (socket.isOpen) {
        socket.send(commandFrame('terminal.close', { terminalId }));
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    open.splice(0).forEach((socket) => socket.close());
  });

  async function connect(
    options: { authTime?: Date | null; clientId?: string; installId?: string } = {},
  ): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({
          subject: SUBJECT,
          authTime: options.authTime === undefined ? new Date() : options.authTime,
          ...(options.clientId === undefined ? {} : { clientId: options.clientId }),
        }),
        locale: 'en',
        client:
          options.installId === undefined
            ? { kind: 'web', version: '0.0.0' }
            : { kind: 'mobile', version: '0.0.0', installId: options.installId },
      }),
    );
    await until(socket, 'connection.ready');
    return socket;
  }

  async function openIn(
    socket: TestSocket,
    folder: string,
    extra: Record<string, unknown> = {},
  ): Promise<Envelope> {
    socket.send(commandFrame('terminal.open', { folder, cols: 80, rows: 24, ...extra }));
    const reply = await answer(socket);
    if (reply.type === 'terminal.opened') {
      live.push({ socket, terminalId: String(reply.payload?.['terminalId']) });
    }
    return reply;
  }

  async function typed(socket: TestSocket, terminalId: string, line: string, marker: string) {
    socket.send(commandFrame('terminal.input', { terminalId, data: line }));
    let text = '';
    for (let taken = 0; taken < 400 && !text.includes(marker); taken += 1) {
      const frame = await socket.next();
      if (frame.type === 'terminal.output') {
        text += String(frame.payload?.['data']);
      }
    }
    return text;
  }

  describe('the origin — only the web, and the declaration proves nothing', () => {
    it('refuses a connection of the app, with an installation — S-09', async () => {
      const token = await identity.accessToken({ subject: SUBJECT });
      await request(harness.app.getHttpServer())
        .post('/devices')
        .set('authorization', `Bearer ${token}`)
        .send({
          installId: 'install-terminal',
          name: 'Pixel',
          platform: 'android',
          appVersion: '1.0.0',
        })
        .expect(201);
      const socket = await connect({ installId: 'install-terminal' });

      const refusal = await openIn(socket, layout.mine);

      expect(refusal.payload).toMatchObject({
        code: 'FORBIDDEN',
        messageKey: 'terminal.error.webOnly',
      });
    });

    it("refuses the app's token that declares itself web, without an installation — S-10", async () => {
      const socket = await connect({ clientId: 'remote-claude-mobile' });

      const refusal = await openIn(socket, layout.mine);

      expect(refusal.payload).toMatchObject({
        code: 'FORBIDDEN',
        messageKey: 'terminal.error.webOnly',
      });
    });
  });

  describe('the step-up', () => {
    it('refuses a stale sign-in, carrying the window as maxAgeSeconds — S-21', async () => {
      const socket = await connect({ authTime: STALE() });

      const refusal = await openIn(socket, layout.mine);

      expect(refusal.payload).toMatchObject({
        code: 'STEP_UP_REQUIRED',
        params: { maxAgeSeconds: 60 },
      });
    });

    it('a renewed token with the same auth_time still does not satisfy it — S-19', async () => {
      const authTime = STALE();
      const socket = await connect({ authTime });
      socket.send(
        commandFrame('connection.reauthenticate', {
          token: await identity.accessToken({ subject: SUBJECT, authTime }),
        }),
      );
      expect((await answer(socket)).kind).toBe('ack');

      expect((await openIn(socket, layout.mine)).payload).toMatchObject({
        code: 'STEP_UP_REQUIRED',
      });
    });

    it('a fresh sign-in on the same connection opens — S-20', async () => {
      const socket = await connect({ authTime: STALE() });
      expect((await openIn(socket, layout.mine)).payload).toMatchObject({
        code: 'STEP_UP_REQUIRED',
      });

      socket.send(
        commandFrame('connection.reauthenticate', {
          token: await identity.accessToken({ subject: SUBJECT, authTime: new Date() }),
        }),
      );
      expect((await answer(socket)).kind).toBe('ack');

      expect((await openIn(socket, layout.mine)).type).toBe('terminal.opened');
    });
  });

  describe('the folder — the allowlist decides where the shell is born, and only that', () => {
    it('is born in the real path of the folder, which pwd confirms — S-49', async () => {
      const socket = await connect();

      const opened = await openIn(socket, path.join(layout.mine, 'link'));
      const real = realpathSync(path.join(layout.mine, 'real'));

      expect(opened.payload?.['folder']).toBe(real);
      const output = await typed(
        socket,
        String(opened.payload?.['terminalId']),
        'echo "cwd=$(pwd)"\n',
        `cwd=${real}`,
      );
      expect(output).toContain(`cwd=${real}`);
    });

    it.each([
      ['a folder outside every root', () => layout.outside, 'WORKSPACE_NOT_ALLOWED'],
      [
        'a link that escapes the root',
        () => path.join(layout.mine, 'escape'),
        'WORKSPACE_NOT_ALLOWED',
      ],
      ['a folder that does not exist', () => path.join(layout.mine, 'gone'), 'WORKSPACE_NOT_FOUND'],
      ['a file', () => path.join(layout.mine, 'notes.txt'), 'WORKSPACE_NOT_A_DIRECTORY'],
      ["somebody else's root", () => layout.theirs, 'FORBIDDEN'],
    ])('refuses %s — S-50, S-51', async (_label, folder, code) => {
      const socket = await connect();

      expect((await openIn(socket, folder())).payload).toMatchObject({ code });
    });
  });

  describe('the profile', () => {
    it('refuses a profile that is none of the user profiles — S-31', async () => {
      const socket = await connect();

      expect(
        (await openIn(socket, layout.mine, { profile: 'no-such-shell' })).payload,
      ).toMatchObject({
        code: 'INVALID_INPUT',
        messageKey: 'terminal.error.unknownProfile',
      });
    });

    it('opens the saved default, and falls back to the account shell once it leaves the disk — S-112, S-114', async () => {
      const directory = mkdtempSync(path.join(tmpdir(), 'rc-custom-shell-'));
      const custom = path.join(directory, 'mysh');
      copyFileSync('/bin/sh', custom);
      const token = await identity.accessToken({ subject: SUBJECT });
      await request(harness.app.getHttpServer())
        .put('/terminals/profiles')
        .set('authorization', `Bearer ${token}`)
        .send({
          custom: [{ name: 'mysh', path: custom, args: [] }],
          defaultProfile: 'mysh',
          shellIntegration: true,
        })
        .expect(200);
      const socket = await connect();

      const withDefault = await openIn(socket, layout.mine);
      expect(withDefault.payload).toMatchObject({ profile: 'mysh', shell: custom });

      rmSync(directory, { recursive: true, force: true });
      const fallback = await openIn(socket, layout.mine);
      expect(fallback.payload).toMatchObject({
        profile: path.basename(userInfo().shell ?? '/bin/sh'),
      });
    });
  });
});
