import { userInfo } from 'node:os';
import { basename } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

async function until(socket: TestSocket, type: string, limit = 400): Promise<Envelope> {
  const seen: string[] = [];

  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    seen.push(
      `${frame.type}${frame.kind === 'error' ? `(${String(frame.payload?.['code'])})` : ''}`,
    );

    if (frame.type === type) {
      return frame;
    }
  }

  throw new Error(`no ${type} in: ${seen.join(', ')}`);
}

/**
 * Reads frames until the direct answer to a `terminal.input` already sent — its own ack, or the
 * error it was refused with — skipping anything else in flight (a `terminal.detached` from
 * somebody else's reattach, `terminal.output` of earlier input, and the like).
 */
async function inputVerdict(socket: TestSocket, limit = 20): Promise<string> {
  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    if (frame.kind === 'error') {
      return String(frame.payload?.['code']);
    }
    if (frame.kind === 'ack' && frame.payload?.['command'] === 'terminal.input') {
      return 'accepted';
    }
  }

  throw new Error('no answer to terminal.input seen');
}

/** Counts, among up to 20 answers, the one `terminal.close` ack and every `TERMINAL_NOT_FOUND` refusal. */
async function tallyBurstAnswers(
  socket: TestSocket,
): Promise<{ accepted: boolean; refusals: number }> {
  let accepted = false;
  let refusals = 0;

  for (let taken = 0; taken < 20 && !(accepted && refusals > 0); taken += 1) {
    const frame = await socket.next();
    if (frame.kind === 'ack' && frame.payload?.['command'] === 'terminal.close') {
      accepted = true;
    } else if (frame.kind === 'error' && frame.payload?.['code'] === 'TERMINAL_NOT_FOUND') {
      refusals += 1;
    }
  }

  return { accepted, refusals };
}

/**
 * The life of a terminal over the real gateway, against a real shell — plan 12, F1 · B-10.
 *
 * Postgres and the identity server come up for every suite that boots the app at all — the
 * terminal's trail (B-12) and its profiles (B-14) live in that database; nothing here is special to the
 * terminal beyond the allowlist's `terminal:` section and a token with `auth_time` (D-02).
 *
 * Every terminal a test opens is closed in `afterEach` — not just the sockets: a live shell left
 * running past its own test competes for the same PTYs and the same installation ceiling as the
 * next one, which is exactly the kind of cross-test interference this suite does not want to
 * explain away as load.
 */
/** A second subject, also allowed to use the terminal — "somebody else", for S-71/S-85. */
const STRANGER = 'auth|stranger';

/** Older than the default 60 s step-up window the test app configures (S-84). */
const STALE_AUTH_TIME = new Date(Date.now() - 120_000);

/** Well-formed ULID (26 chars), never minted by the registry — S-72/S-85's "unknown id". */
const UNKNOWN_TERMINAL_ID = '01JA0000000000000000000000';

describe('the life of a terminal over the gateway — plan 12, D-07, F1 · B-10', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;
  const open: TestSocket[] = [];
  const liveTerminals: { socket: TestSocket; terminalId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT, STRANGER], [], [SUBJECT, STRANGER]);

    harness = await startTestApp(database.url, identity, undefined, allowlist);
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
    // One beat for the close to actually ask the PTY to end, before the next test's own opens.
    await new Promise((resolve) => setTimeout(resolve, 50));

    open.splice(0).forEach((socket) => socket.close());
  });

  async function connect(
    subject: string = SUBJECT,
    authTime: Date | null = new Date(),
  ): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject, authTime }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await until(socket, 'connection.ready');

    return socket;
  }

  async function openTerminal(socket: TestSocket): Promise<Envelope> {
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const opened = await until(socket, 'terminal.opened');
    liveTerminals.push({ socket, terminalId: String(opened.payload?.['terminalId']) });

    return opened;
  }

  it('opens a real shell, naming the folder, the account shell profile and its size — S-41, S-112', async () => {
    const socket = await connect();

    const opened = await openTerminal(socket);

    expect(opened.payload).toMatchObject({
      folder: allowlist.root,
      // No `profile` asked and none saved: the account's own shell (B-14, S-112).
      profile: basename(userInfo().shell ?? '/bin/sh'),
      cols: 80,
      rows: 24,
    });
    expect(typeof opened.payload?.['terminalId']).toBe('string');
    expect(typeof opened.payload?.['shell']).toBe('string');
  });

  it('delivers what the shell writes, as terminal.output, numbered from 1', async () => {
    const socket = await connect();
    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);

    socket.send(commandFrame('terminal.input', { terminalId, data: 'echo hello-terminal\n' }));

    const seen: string[] = [];
    let saw = false;
    for (let i = 0; i < 50 && !saw; i += 1) {
      const frame = await until(socket, 'terminal.output');
      seen.push(String(frame.payload?.['data']));
      if (seen.join('').includes('hello-terminal')) {
        saw = true;
        expect(frame.seq).toBeGreaterThanOrEqual(1);
      }
    }

    expect(saw).toBe(true);
  });

  it('resizes the real pty, answering command.accepted', async () => {
    const socket = await connect();
    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);

    socket.send(commandFrame('terminal.resize', { terminalId, cols: 120, rows: 40 }));

    const ack = await until(socket, 'command.accepted');
    expect(ack.payload).toEqual({ command: 'terminal.resize' });
  });

  it(
    'a reattach from another connection takes the terminal over — the first is detached, ' +
      'its input is then locked, and the second gets the snapshot and the live seq — D-07, S-86',
    async () => {
      const first = await connect();
      const opened = await openTerminal(first);
      const terminalId = String(opened.payload?.['terminalId']);
      // Something on screen, so the snapshot the reattach gets is not empty.
      first.send(commandFrame('terminal.input', { terminalId, data: 'echo on-screen\n' }));
      await until(first, 'terminal.output');

      const second = await connect();
      second.send(commandFrame('terminal.attach', { terminalId }));
      const attached = await until(second, 'terminal.attached');

      expect(attached.payload).toMatchObject({ terminalId, cols: 80, rows: 24 });
      expect(typeof attached.payload?.['snapshot']).toBe('string');
      expect(Number(attached.payload?.['seq'])).toBeGreaterThanOrEqual(1);

      const detached = await until(first, 'terminal.detached');
      expect(detached.payload).toEqual({ terminalId, reason: 'attachedElsewhere' });

      first.send(commandFrame('terminal.input', { terminalId, data: 'echo still-typing\n' }));
      const refusal = await first.next();
      expect(refusal.kind).toBe('error');
      expect(refusal.payload?.['code']).toBe('TERMINAL_LOCKED');
    },
  );

  it('closes idempotently — the second close is command.accepted too — S-75', async () => {
    const socket = await connect();
    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);

    socket.send(commandFrame('terminal.close', { terminalId }));
    expect((await until(socket, 'command.accepted')).payload).toEqual({
      command: 'terminal.close',
    });

    socket.send(commandFrame('terminal.close', { terminalId }));
    expect((await until(socket, 'command.accepted')).payload).toEqual({
      command: 'terminal.close',
    });
  });

  it('the shell exiting on its own is announced as terminal.exited, reason processExited', async () => {
    const socket = await connect();
    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);

    socket.send(commandFrame('terminal.input', { terminalId, data: 'exit\n' }));

    const exited = await until(socket, 'terminal.exited');
    expect(exited.payload).toMatchObject({ terminalId, reason: 'processExited' });
  });

  it("refuses input, resize and close on somebody else's terminal — TERMINAL_NOT_FOUND, S-71", async () => {
    const owner = await connect(SUBJECT);
    const opened = await openTerminal(owner);
    const terminalId = String(opened.payload?.['terminalId']);

    const stranger = await connect(STRANGER);

    stranger.send(commandFrame('terminal.input', { terminalId, data: 'echo nope\n' }));
    expect((await stranger.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });

    stranger.send(commandFrame('terminal.resize', { terminalId, cols: 100, rows: 30 }));
    expect((await stranger.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });

    stranger.send(commandFrame('terminal.close', { terminalId }));
    expect((await stranger.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });
  });

  it('refuses input, resize and close on an unknown or already-exited id — TERMINAL_NOT_FOUND, S-72', async () => {
    const socket = await connect();

    socket.send(commandFrame('terminal.input', { terminalId: UNKNOWN_TERMINAL_ID, data: 'x' }));
    expect((await socket.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });

    socket.send(
      commandFrame('terminal.resize', { terminalId: UNKNOWN_TERMINAL_ID, cols: 100, rows: 30 }),
    );
    expect((await socket.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });

    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);
    socket.send(commandFrame('terminal.input', { terminalId, data: 'exit\n' }));
    await until(socket, 'terminal.exited');

    socket.send(commandFrame('terminal.input', { terminalId, data: 'echo dead\n' }));
    expect((await socket.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });
  });

  it('a resize reaches the real process — stty size shows the new size — S-73', async () => {
    const socket = await connect();
    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);

    socket.send(commandFrame('terminal.resize', { terminalId, cols: 120, rows: 40 }));
    await until(socket, 'command.accepted');

    socket.send(commandFrame('terminal.input', { terminalId, data: 'stty size\n' }));

    const seen: string[] = [];
    let saw = false;
    for (let i = 0; i < 50 && !saw; i += 1) {
      const frame = await until(socket, 'terminal.output');
      seen.push(String(frame.payload?.['data']));
      if (seen.join('').includes('40 120')) {
        saw = true;
      }
    }

    expect(saw).toBe(true);
  });

  it('a burst of input right after close never crashes the backend — S-77', async () => {
    const socket = await connect();
    const opened = await openTerminal(socket);
    const terminalId = String(opened.payload?.['terminalId']);

    socket.send(commandFrame('terminal.close', { terminalId }));
    for (let i = 0; i < 10; i += 1) {
      socket.send(commandFrame('terminal.input', { terminalId, data: `echo ${String(i)}\n` }));
    }

    const { accepted, refusals } = await tallyBurstAnswers(socket);

    expect(accepted).toBe(true);
    expect(refusals).toBeGreaterThan(0);
    expect(socket.isOpen).toBe(true);

    // The connection, and the backend behind it, are still perfectly usable afterwards.
    await expect(openTerminal(socket)).resolves.toMatchObject({ type: 'terminal.opened' });
  });

  it('reattaching from another connection with a stale credential needs step-up — S-84', async () => {
    const owner = await connect(SUBJECT);
    const opened = await openTerminal(owner);
    const terminalId = String(opened.payload?.['terminalId']);

    const stale = await connect(SUBJECT, STALE_AUTH_TIME);
    stale.send(commandFrame('terminal.attach', { terminalId }));

    const refusal = await stale.next();
    expect(refusal.payload).toMatchObject({ code: 'STEP_UP_REQUIRED' });
  });

  it("reattaching an unknown id, or somebody else's, is TERMINAL_NOT_FOUND — S-85", async () => {
    const owner = await connect(SUBJECT);
    const opened = await openTerminal(owner);
    const terminalId = String(opened.payload?.['terminalId']);

    const stranger = await connect(STRANGER);
    stranger.send(commandFrame('terminal.attach', { terminalId }));
    expect((await stranger.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });

    owner.send(commandFrame('terminal.attach', { terminalId: UNKNOWN_TERMINAL_ID }));
    expect((await owner.next()).payload).toMatchObject({ code: 'TERMINAL_NOT_FOUND' });
  });

  it('two simultaneous reattaches leave exactly one connection watching — S-87', async () => {
    const owner = await connect();
    const opened = await openTerminal(owner);
    const terminalId = String(opened.payload?.['terminalId']);

    const [first, second] = await Promise.all([connect(), connect()]);
    first.send(commandFrame('terminal.attach', { terminalId }));
    second.send(commandFrame('terminal.attach', { terminalId }));

    // Both reattaches succeed from the use case's own point of view — the invariant is about who
    // ends up as the *watcher*, not about either attach being refused.
    await until(first, 'terminal.attached');
    await until(second, 'terminal.attached');

    // `terminal.input` is the one command that also checks who currently watches (D-07): exactly
    // one of the two is let through, the other is TERMINAL_LOCKED — never both, never neither.
    first.send(commandFrame('terminal.input', { terminalId, data: 'echo from-first\n' }));
    second.send(commandFrame('terminal.input', { terminalId, data: 'echo from-second\n' }));

    const verdicts = await Promise.all([inputVerdict(first), inputVerdict(second)]);
    expect(verdicts.sort()).toEqual(['TERMINAL_LOCKED', 'accepted']);
  });

  it('reattaching twice from the same connection never delivers the same seq twice — S-88', async () => {
    const owner = await connect();
    const opened = await openTerminal(owner);
    const terminalId = String(opened.payload?.['terminalId']);

    const viewer = await connect();
    viewer.send(commandFrame('terminal.attach', { terminalId }));
    await until(viewer, 'terminal.attached');
    viewer.send(commandFrame('terminal.attach', { terminalId }));
    await until(viewer, 'terminal.attached');

    viewer.send(commandFrame('terminal.input', { terminalId, data: 'echo once\n' }));

    const seqsSeen: number[] = [];
    let saw = false;
    for (let i = 0; i < 30 && !saw; i += 1) {
      const frame = await until(viewer, 'terminal.output');
      seqsSeen.push(Number(frame.seq));
      if (String(frame.payload?.['data']).includes('once')) {
        saw = true;
      }
    }

    expect(saw).toBe(true);
    expect(new Set(seqsSeen).size).toBe(seqsSeen.length);
  });
});
