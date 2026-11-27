import { writeFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { CLOCK } from '@application/shared';
import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import { TerminalReaperJob } from '@infra/jobs/terminal-reaper.job';
import { WS_SETTINGS, wsSettingsFrom } from '@infra/websocket/limits';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestAllowlist, TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { untilTrail } from '../../../../support/app/terminal-trail';

/** The floor of both: short enough that a suite using a real `FixedClock` need not wait for it. */
const GRACE_MS = 10_000;
const IDLE_MS = 60_000;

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
 * The time-driven half of the terminal's life cycle, against a real gateway and a real shell —
 * plan 12, D-06, F1 · B-11.
 *
 * `CLOCK` is overridden so the detach grace and the idle TTL are provable by advancing a
 * `FixedClock` and running `TerminalReaperJob.sweep()` directly, the same way
 * `session-lifecycle.gateway.spec.ts` proves the session idle reaper — no suite should wait a real
 * ten seconds for a timer it can advance instead.
 */
describe('the time-driven end of a terminal — plan 12, D-06, B-11', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let allowlist: TestAllowlist;
  let harness: TestApp;
  let clock: FixedClock;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    allowlist = writeTestAllowlist([SUBJECT], [], [SUBJECT]);
    clock = new FixedClock(new Date());

    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder
          .overrideProvider(CLOCK)
          .useValue(clock)
          .overrideProvider(WS_SETTINGS)
          .useFactory({
            inject: [APP_CONFIG],
            // Short, so S-97 proves the close happens without a suite waiting a real minute for it.
            factory: (config: AppConfig) => ({ ...wsSettingsFrom(config), reauthGraceMs: 100 }),
          }),
      allowlist,
      { RC_TERMINAL_DETACH_GRACE_MS: String(GRACE_MS), RC_TERMINAL_IDLE_TTL_MS: String(IDLE_MS) },
    );
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  afterEach(() => {
    open.splice(0).forEach((socket) => socket.close());

    // Reaps whatever the test left running, so the per-user ceiling never piles up across tests —
    // two passes, since the first only ends an idle terminal and the second removes it (B-11's own
    // "one more pass before removal", proven in `reap-terminals.use-case.spec.ts`).
    clock.advance(IDLE_MS * 2);
    sweep();
    sweep();
  });

  async function connect(subject: string = SUBJECT): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject, authTime: clock.now() }),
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
    return String(opened.payload?.['terminalId']);
  }

  const sweep = () => harness.app.get(TerminalReaperJob).sweep();

  it('ends a detached terminal once the grace runs out, and the trail closes — S-89', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    socket.close();
    // Lets the gateway's own disconnect handling (and this tracker) run before the sweep looks.
    await new Promise((resolve) => setTimeout(resolve, 50));

    clock.advance(GRACE_MS);
    expect(sweep().viewerGone).toBe(1);

    // Nobody was watching, so nothing was delivered — the grace ended it all the same.
    const reconnected = await connect();
    reconnected.send(commandFrame('terminal.input', { terminalId, data: 'x' }));
    const verdict = await until(reconnected, 'error');
    expect(verdict.payload?.['code']).toBe('TERMINAL_NOT_FOUND');

    // The shell really died, and the trail says why — once the process is gone (B-12).
    const closed = await untilTrail(harness, terminalId, 'terminal.closed');
    expect(closed.details).toMatchObject({ reason: 'viewerGone' });
  });

  it('a folder tab closed with the page still open detaches its terminal, and the grace ends it — S-141', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    socket.send(commandFrame('terminal.detach', { terminalId }));
    expect((await until(socket, 'command.accepted')).payload).toMatchObject({
      command: 'terminal.detach',
    });
    // The socket stays open — only this terminal is no longer watched.
    clock.advance(GRACE_MS - 1);
    expect(sweep().viewerGone).toBe(0);
    clock.advance(1);
    expect(sweep().viewerGone).toBe(1);

    const closed = await untilTrail(harness, terminalId, 'terminal.closed');
    expect(closed.details).toMatchObject({ reason: 'viewerGone' });
    expect(socket.isOpen).toBe(true);
  });

  it('survives a reconnect inside the grace — reattaching cancels it — S-90', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    socket.close();
    await new Promise((resolve) => setTimeout(resolve, 50));

    const reconnected = await connect();
    reconnected.send(commandFrame('terminal.attach', { terminalId }));
    await until(reconnected, 'terminal.attached');

    clock.advance(GRACE_MS);
    expect(sweep().viewerGone).toBe(0);

    reconnected.send(commandFrame('terminal.resize', { terminalId, cols: 100, rows: 30 }));
    await until(reconnected, 'command.accepted');
  });

  it('ends an idle terminal even while watched — output alone never resets the clock — S-92', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    // Output, not input — never counts.
    socket.send(commandFrame('terminal.resize', { terminalId, cols: 100, rows: 30 }));
    await until(socket, 'command.accepted');

    clock.advance(IDLE_MS);
    expect(sweep().idleTimeout).toBe(1);

    const exited = await until(socket, 'terminal.exited');
    expect(exited.payload).toMatchObject({ terminalId, reason: 'idleTimeout' });
  });

  it('a keystroke resets the idle clock — S-92', async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    clock.advance(IDLE_MS - 1);
    socket.send(commandFrame('terminal.input', { terminalId, data: 'x' }));
    await until(socket, 'command.accepted');

    clock.advance(1);
    expect(sweep().idleTimeout).toBe(0);
  });

  it("a terminal already open outlives its opener's sign-in going stale — S-24", async () => {
    const socket = await connect();
    const terminalId = await openTerminal(socket);

    // Twice 50 s: well past the 60 s step-up window, each step inside the idle TTL.
    for (const step of [1, 2]) {
      clock.advance(IDLE_MS - 10_000);
      socket.send(
        commandFrame('terminal.input', { terminalId, data: `echo step-${String(step)}\n` }),
      );
      await until(socket, 'command.accepted');
    }

    expect(sweep()).toMatchObject({ viewerGone: 0, idleTimeout: 0 });
    socket.send(commandFrame('terminal.resize', { terminalId, cols: 100, rows: 30 }));
    expect((await until(socket, 'command.accepted')).payload).toMatchObject({
      command: 'terminal.resize',
    });
  });

  it('a token expiring on an open socket closes it, and the terminal dies on the same grace — S-97', async () => {
    // `exp` is seconds-granularity (`Math.floor`), so the margin has to clear a full second of
    // rounding, not just the nominal gap, or the token can read as already expired.
    const soonToExpire = await identity.accessToken({
      subject: SUBJECT,
      authTime: clock.now(),
      expiresAt: new Date(Date.now() + 2_000),
    });
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: soonToExpire,
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await until(socket, 'connection.ready');
    const terminalId = await openTerminal(socket);

    // Expiry (up to ~3 s away, by the rounding above) plus the shortened `reauthGraceMs` (100 ms).
    await new Promise((resolve) => setTimeout(resolve, 3_500));
    expect(socket.isOpen).toBe(false);

    clock.advance(GRACE_MS);
    expect(sweep().viewerGone).toBe(1);

    const reconnected = await connect();
    reconnected.send(commandFrame('terminal.input', { terminalId, data: 'x' }));
    const refusal = await until(reconnected, 'error');
    expect(refusal.payload?.['code']).toBe('TERMINAL_NOT_FOUND');
  }, 15_000);

  describe('an allowlist reload — D-08, S-06, S-07', () => {
    function declare(terminalUsers: readonly string[]): void {
      // `terminal:` with no `users:` under it is a dangling key — YAML parses it as `null`, and
      // the schema wants the section **absent**, not `null`, to mean "nobody" (D-08). An explicit
      // `users: []` says the same thing in writing; omitting the section entirely says it by its
      // own absence — either is valid, a lone `terminal:` key is neither.
      const terminalSection =
        terminalUsers.length === 0 ? '' : `terminal:\n  users: [${terminalUsers.join(', ')}]\n`;
      writeFileSync(
        allowlist.file,
        `roots:\n  - path: ${allowlist.root}\n    label: app\n    users: [${SUBJECT}]\n${terminalSection}`,
        'utf8',
      );
    }

    afterEach(() => {
      declare([SUBJECT]);
      process.emit('SIGHUP', 'SIGHUP');
    });

    it('ends a running terminal of a user the reload revoked, and refuses their next open — S-06', async () => {
      const socket = await connect();
      const terminalId = await openTerminal(socket);

      declare([]);
      process.emit('SIGHUP', 'SIGHUP');

      const exited = await until(socket, 'terminal.exited');
      expect(exited.payload).toMatchObject({ terminalId, reason: 'disabled' });

      socket.send(commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }));
      const refusal = await until(socket, 'error');
      expect(refusal.payload?.['code']).toBe('TERMINAL_DISABLED');
    });

    it('lets a newly-added user open without a restart — S-07', async () => {
      declare([]);
      process.emit('SIGHUP', 'SIGHUP');
      const deniedSocket = await connect();
      deniedSocket.send(
        commandFrame('terminal.open', { folder: allowlist.root, cols: 80, rows: 24 }),
      );
      expect((await until(deniedSocket, 'error')).payload?.['code']).toBe('TERMINAL_DISABLED');

      declare([SUBJECT]);
      process.emit('SIGHUP', 'SIGHUP');

      const allowedSocket = await connect();
      const terminalId = await openTerminal(allowedSocket);
      expect(typeof terminalId).toBe('string');
    });
  });
});
