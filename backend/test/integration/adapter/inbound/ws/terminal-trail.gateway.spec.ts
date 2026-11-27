import { realpathSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { terminalTrail, untilTrail, wholeTrailText } from '../../../../support/app/terminal-trail';

/** In the workspace allowlist, but not in its `terminal:` section — S-106. */
const OUTSIDER = 'auth|outsider';

/** What the human types at a hidden prompt — it must reach nothing but the shell (S-105). */
const PASSWORD = 'pw-marker-7f3c91d2';

async function until(socket: TestSocket, type: string, limit = 400): Promise<Envelope> {
  for (let taken = 0; taken < limit; taken += 1) {
    const frame = await socket.next();
    if (frame.type === type) {
      return frame;
    }
  }
  throw new Error(`no ${type}`);
}

/** Reads `terminal.output` until the accumulated text contains `marker`. */
async function untilOutput(socket: TestSocket, marker: string, limit = 400): Promise<string> {
  let text = '';
  for (let taken = 0; taken < limit && !text.includes(marker); taken += 1) {
    const frame = await socket.next();
    if (frame.type === 'terminal.output') {
      text += String(frame.payload?.['data']);
    }
  }
  if (!text.includes(marker)) {
    throw new Error(`no ${marker} in the output`);
  }
  return text;
}

/**
 * The terminal's trail over the real gateway, against a real shell and a real database — plan 12,
 * F1 · B-12, D-03: open, take over and close are in `audit_events`; a keystroke never is, nor in the
 * log; and a refusal is a `warn` line, never a row.
 */
describe('the trail of a terminal — plan 12, B-12, D-03', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT, OUTSIDER], [], [SUBJECT]);
    harness = await startTestApp(database.url, identity, undefined, allowlist);
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  afterEach(() => {
    open.splice(0).forEach((socket) => socket.close());
  });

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

  async function openTerminal(socket: TestSocket): Promise<string> {
    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    return String((await until(socket, 'terminal.opened')).payload?.['terminalId']);
  }

  async function closeTerminal(socket: TestSocket, terminalId: string): Promise<void> {
    socket.send(commandFrame('terminal.close', { terminalId }));
    await until(socket, 'terminal.exited');
  }

  it('records terminal.opened with who, where, which shell and the socket — S-100', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    const [opened] = await terminalTrail(harness, terminalId);

    expect(opened).toMatchObject({
      kind: 'terminal.opened',
      user_id: SUBJECT,
      subject_label: realpathSync(allowlist.root),
      details: {
        folder: realpathSync(allowlist.root),
        profile: expect.any(String),
        shell: expect.any(String),
        cols: 80,
        rows: 24,
        connectionId: expect.any(String),
        clientKind: 'web',
        address: expect.stringMatching(/127\.0\.0\.1|::1/),
      },
    });
    await closeTerminal(socket, terminalId);
  });

  it('closes the trail once, with duration, code, reason and the bytes counted — S-102, S-75', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);
    socket.send(commandFrame('terminal.input', { terminalId, data: 'echo trail-$((40+2))\n' }));
    await untilOutput(socket, 'trail-42');

    socket.send(commandFrame('terminal.close', { terminalId }));
    socket.send(commandFrame('terminal.close', { terminalId }));
    const closed = await untilTrail(harness, terminalId, 'terminal.closed');
    // A beat for a second closing line, were there going to be one.
    await new Promise((resolve) => setTimeout(resolve, 300));

    const closings = (await terminalTrail(harness, terminalId)).filter(
      (row) => row.kind === 'terminal.closed',
    );
    expect(closings).toHaveLength(1);
    expect(closed.details).toMatchObject({
      reason: 'closedByUser',
      durationMs: expect.any(Number),
      bytesIn: 'echo trail-$((40+2))\n'.length,
      bytesOut: expect.any(Number),
    });
    expect(Number(closed.details?.['bytesOut'])).toBeGreaterThan(0);
    expect(closed.details).toHaveProperty('code');
    expect(closed.details).toHaveProperty('signal');
  });

  it('records terminal.attached for the connection that takes the terminal over — S-104', async () => {
    const first = await connect();
    const terminalId = await openTerminal(first);
    const second = await connect();

    second.send(commandFrame('terminal.attach', { terminalId }));
    await until(second, 'terminal.attached');

    const rows = await terminalTrail(harness, terminalId);
    const opened = rows.find((row) => row.kind === 'terminal.opened');
    const attached = rows.find((row) => row.kind === 'terminal.attached');
    expect(attached?.details).toMatchObject({ clientKind: 'web', address: expect.any(String) });
    expect(attached?.details?.['connectionId']).not.toBe(opened?.details?.['connectionId']);
    await closeTerminal(second, terminalId);
  });

  it('a password typed at a hidden prompt is in no row of the trail and no line of the log — S-105', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    socket.send(
      commandFrame('terminal.input', { terminalId, data: 'read -rs secret; echo got-$((1+1))\n' }),
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    socket.send(commandFrame('terminal.input', { terminalId, data: `${PASSWORD}\n` }));
    await untilOutput(socket, 'got-2');
    await closeTerminal(socket, terminalId);
    await untilTrail(harness, terminalId, 'terminal.closed');

    expect(await wholeTrailText(harness)).not.toContain(PASSWORD);
    expect(JSON.stringify(harness.log.lines)).not.toContain(PASSWORD);
    // The proof is only worth something if the log was listening at `debug` all along.
    expect(harness.log.lines.some((line) => line.level === 'debug')).toBe(true);
  });

  it('a refused open is a warn line in the log, and no row in the trail — S-106, S-03', async () => {
    const socket = await connect(OUTSIDER);

    socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
    const refusal = await until(socket, 'error');

    expect(refusal.payload).toMatchObject({ code: 'TERMINAL_DISABLED' });
    expect(
      harness.log
        .withOp('ws.command')
        .some(
          (line) =>
            line.level === 'warn' &&
            line['type'] === 'terminal.open' &&
            JSON.stringify(line['err']).includes('TERMINAL_DISABLED'),
        ),
    ).toBe(true);
    expect((await terminalTrail(harness)).filter((row) => row.user_id === OUTSIDER)).toEqual([]);
  });
});
