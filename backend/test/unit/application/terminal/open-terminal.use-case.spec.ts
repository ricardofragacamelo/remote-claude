import { describe, expect, it } from 'vitest';

import { StepUpRequiredError, UserId } from '@domain/auth';
import type { Principal } from '@domain/auth';
import {
  TerminalDimensionsInvalidError,
  TerminalDisabledError,
  TerminalLimitReachedError,
  TerminalSpawnFailedError,
} from '@domain/terminal';
import { WorkspaceNotAllowedError } from '@domain/workspace';
import { OpenTerminalUseCase, TerminalEnder, TerminalRegistry } from '@application/terminal';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import { FakePtyPort } from '../../../support/fakes/fake-pty';
import { FakeTerminalAllowlist } from '../../../support/fakes/fake-terminal-allowlist';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirrorPort } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { SequentialIds } from '../../../support/fakes/sequential-ids';
import { StubDirectoryProbe } from '../../../support/fakes/stub-directory.probe';
import { InMemoryWorkspaceUsageRepository } from '../../../support/fakes/in-memory-workspace-usage.repository';
import { aWorkspace, anAllowlist } from '../../../support/builders/workspace.builder';
import { A_CONNECTION, aRecordingTrail } from '../../../support/fakes/recording-terminal-trail';

const WEB_CLIENT_ID = 'remote-claude-web';
const WINDOW_MS = 5 * 60_000;
const FLOW = { highWaterBytes: 1_000, lowWaterBytes: 200, recheckIntervalMs: 100 };
const NOW = new Date('2026-11-20T12:00:00.000Z');
const OWNER = UserId.create('auth|owner');
const ZSH = { profile: 'zsh', shell: '/bin/zsh', args: ['-l'], shellIntegration: true };

/** A resolver that always answers `ZSH`, and remembers what it was asked. */
function aResolver() {
  const asked: (string | undefined)[] = [];
  return {
    asked,
    execute: async (_userId: UserId, named: string | undefined) => {
      asked.push(named);
      return Promise.resolve(ZSH);
    },
  };
}

function principal(overrides: Partial<Principal> = {}): Principal {
  return {
    userId: OWNER,
    clientId: WEB_CLIENT_ID,
    installId: null,
    authTime: NOW,
    ...overrides,
  };
}

function setUp(limits = { maxPerUser: 5, maxConcurrent: 20 }) {
  const allowlist = new FakeTerminalAllowlist();
  const workspace = aWorkspace({ root: '/srv/projects', users: [OWNER.value] });
  const directories = StubDirectoryProbe.directories('/srv/projects/app');
  const workspaces = new ResolveWorkspaceUseCase(
    { current: () => anAllowlist([workspace]) },
    directories,
    new InMemoryWorkspaceUsageRepository(),
    new FixedClock(NOW),
  );
  const registry = new TerminalRegistry(limits);
  const pty = new FakePtyPort();
  const mirrors = new FakeTerminalMirrorPort();
  const broadcaster = new FakeTerminalBroadcaster();
  const ender = new TerminalEnder(broadcaster);
  const ids = new SequentialIds();
  const clock = new FixedClock(NOW);
  const scheduler = new ManualScheduler();
  const profiles = aResolver();
  const { trail, writer, reporter } = aRecordingTrail(clock);
  const window = { stepUpWindowMs: WINDOW_MS };

  const useCase = new OpenTerminalUseCase(
    allowlist,
    workspaces,
    registry,
    pty,
    mirrors,
    broadcaster,
    ender,
    ids,
    clock,
    WEB_CLIENT_ID,
    window,
    scheduler,
    FLOW,
    { profiles, trail },
  );

  return {
    allowlist,
    registry,
    pty,
    mirrors,
    broadcaster,
    ender,
    ids,
    clock,
    scheduler,
    useCase,
    profiles,
    trail,
    writer,
    reporter,
    window,
  };
}

describe('OpenTerminalUseCase — plan 12, F1 · B-09', () => {
  it('opens a terminal on the resolved workspace, running, in the registry', async () => {
    const { useCase, pty, registry } = setUp();

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    expect(terminal.status).toBe('running');
    expect(pty.spawned).toEqual([
      {
        shell: '/bin/zsh',
        args: ['-l'],
        cwd: '/srv/projects/app',
        cols: 80,
        rows: 24,
        shellIntegration: true,
      },
    ]);
    expect(terminal.profile).toBe('zsh');
    expect(registry.find(terminal.id)?.terminal).toBe(terminal);
  });

  it('refuses when the terminal is off for this user, before anything is reserved — S-40', async () => {
    const { useCase, allowlist, registry, pty } = setUp();
    allowlist.deny(OWNER.value);

    await expect(
      useCase.execute({
        principal: principal(),
        folder: '/srv/projects/app',
        connection: A_CONNECTION,
        cols: 80,
        rows: 24,
      }),
    ).rejects.toThrow(TerminalDisabledError);
    expect(registry.countTotal).toBe(0);
    expect(pty.spawned).toHaveLength(0);
  });

  it('refuses a step-up gone stale — S-40', async () => {
    const { useCase } = setUp();

    await expect(
      useCase.execute({
        principal: principal({ authTime: null }),
        folder: '/srv/projects/app',
        connection: A_CONNECTION,
        cols: 80,
        rows: 24,
      }),
    ).rejects.toThrow(StepUpRequiredError);
  });

  it('reads the step-up window in force on every opening — ADR-033', async () => {
    const { useCase, window } = setUp();
    const command = {
      principal: principal({ authTime: new Date(NOW.getTime() - 2 * 60_000) }),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    };

    window.stepUpWindowMs = 60_000;

    await expect(useCase.execute(command)).rejects.toThrow(StepUpRequiredError);

    window.stepUpWindowMs = WINDOW_MS;

    await expect(useCase.execute(command)).resolves.toMatchObject({ terminal: expect.anything() });
  });

  it('refuses dimensions past the ceiling before reserving a slot — S-26', async () => {
    const { useCase, registry, pty } = setUp();

    await expect(
      useCase.execute({
        principal: principal(),
        folder: '/srv/projects/app',
        connection: A_CONNECTION,
        cols: 501,
        rows: 24,
      }),
    ).rejects.toThrow(TerminalDimensionsInvalidError);
    expect(registry.countTotal).toBe(0);
    expect(pty.spawned).toHaveLength(0);
  });

  it('refuses past the per-user ceiling — S-38', async () => {
    const { useCase, registry } = setUp({ maxPerUser: 0, maxConcurrent: 20 });

    await expect(
      useCase.execute({
        principal: principal(),
        folder: '/srv/projects/app',
        connection: A_CONNECTION,
        cols: 80,
        rows: 24,
      }),
    ).rejects.toThrow(TerminalLimitReachedError);
    expect(registry.countTotal).toBe(0);
  });

  it('releases the reservation when the workspace is refused, so the next open can take it', async () => {
    const { useCase, registry } = setUp();

    await expect(
      useCase.execute({
        principal: principal(),
        folder: '/etc',
        connection: A_CONNECTION,
        cols: 80,
        rows: 24,
      }),
    ).rejects.toThrow(WorkspaceNotAllowedError);
    expect(registry.countTotal).toBe(0);
  });

  it('wraps a spawn failure, and releases the reservation', async () => {
    const { useCase, pty, registry } = setUp();
    pty.refuseWith(new Error('ENOENT'));

    await expect(
      useCase.execute({
        principal: principal(),
        folder: '/srv/projects/app',
        connection: A_CONNECTION,
        cols: 80,
        rows: 24,
      }),
    ).rejects.toThrow(TerminalSpawnFailedError);
    expect(registry.countTotal).toBe(0);
  });

  it('moves to exited with the real code and reason processExited when the PTY dies on its own', async () => {
    const { useCase, pty } = setUp();

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    pty.handles[0]?.emitExit({ code: 3, signal: null });

    expect(terminal.isExited).toBe(true);
    expect(terminal.exit).toEqual({ code: 3, signal: null, reason: 'processExited' });
  });

  it('feeds the mirror and broadcasts terminal.output on every chunk of PTY data', async () => {
    const { useCase, pty, mirrors, broadcaster } = setUp();

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    pty.handles[0]?.emitData('$ ls\n');

    expect(mirrors.created[0]?.written).toEqual(['$ ls\n']);
    expect(broadcaster.published).toEqual([
      {
        terminalId: terminal.id.value,
        event: {
          type: 'terminal.output',
          payload: { terminalId: terminal.id.value, data: '$ ls\n' },
        },
      },
    ]);
  });

  it('broadcasts terminal.titleChanged with the same value for title and process', async () => {
    const { useCase, pty, broadcaster } = setUp();

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    pty.handles[0]?.emitTitle('vim');

    expect(broadcaster.published).toEqual([
      {
        terminalId: terminal.id.value,
        event: {
          type: 'terminal.titleChanged',
          payload: { terminalId: terminal.id.value, title: 'vim', process: 'vim' },
        },
      },
    ]);
  });

  it('broadcasts terminal.exited without a signal field when none ended the process', async () => {
    const { useCase, pty, broadcaster } = setUp();

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    pty.handles[0]?.emitExit({ code: 0, signal: null });

    expect(broadcaster.published).toEqual([
      {
        terminalId: terminal.id.value,
        event: {
          type: 'terminal.exited',
          payload: { terminalId: terminal.id.value, code: 0, reason: 'processExited' },
        },
      },
    ]);
  });

  it('ends with disabled, not broken, a terminal whose owner a reload revoked mid-open — S-13', async () => {
    const { registry, pty, mirrors, broadcaster, ids, clock, scheduler, profiles, trail } = setUp();
    const workspace = aWorkspace({ root: '/srv/projects', users: [OWNER.value] });
    const workspaces = new ResolveWorkspaceUseCase(
      { current: () => anAllowlist([workspace]) },
      StubDirectoryProbe.directories('/srv/projects/app'),
      new InMemoryWorkspaceUsageRepository(),
      new FixedClock(NOW),
    );

    // The allowlist check at the top of `execute` sees `true`; a reload lands during the `await`
    // of `workspaces.execute` and has already revoked the user by the time the spawn finishes.
    let allows = true;
    const racingAllowlist = { allowsTerminal: () => allows, anyTerminalUsers: () => true };
    const ender = new TerminalEnder(broadcaster);

    const useCase = new OpenTerminalUseCase(
      racingAllowlist,
      workspaces,
      registry,
      pty,
      mirrors,
      broadcaster,
      ender,
      ids,
      clock,
      WEB_CLIENT_ID,
      { stepUpWindowMs: WINDOW_MS },
      scheduler,
      FLOW,
      { profiles, trail },
    );

    const resolving = workspaces.execute.bind(workspaces);
    workspaces.execute = ((...args: Parameters<typeof resolving>) => {
      allows = false;
      return resolving(...args);
    }) as typeof resolving;

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    expect(terminal.isExited).toBe(true);
    expect(terminal.exit).toEqual({ code: null, signal: null, reason: 'disabled' });
    expect(registry.find(terminal.id)).not.toBeNull();
    expect(pty.handles[0]?.closeCalls).toHaveLength(1);
    expect(broadcaster.published.at(-1)).toEqual({
      terminalId: terminal.id.value,
      event: {
        type: 'terminal.exited',
        payload: { terminalId: terminal.id.value, code: null, reason: 'disabled' },
      },
    });
  });

  it('pauses the PTY once the watcher backs up past the high mark — S-56, D-05', async () => {
    const { useCase, pty, broadcaster, scheduler } = setUp();

    await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    broadcaster.setBufferedBytes(1_001);
    pty.handles[0]?.emitData('a flood of output');

    expect(pty.handles[0]?.pauseCalls).toHaveLength(1);

    broadcaster.setBufferedBytes(0);
    scheduler.fire();

    expect(pty.handles[0]?.resumeCalls).toHaveLength(1);
  });

  it('stops rechecking once the terminal exits paused — no leak past the terminal (S-56)', async () => {
    const { useCase, pty, broadcaster, scheduler } = setUp();

    await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    broadcaster.setBufferedBytes(1_001);
    pty.handles[0]?.emitData('a flood of output');
    pty.handles[0]?.emitExit({ code: 0, signal: null });

    expect(scheduler.armed).toBe(0);
  });

  it('broadcasts terminal.exited with the signal field when one ended the process', async () => {
    const { useCase, pty, broadcaster } = setUp();

    const { terminal } = await useCase.execute({
      principal: principal(),
      folder: '/srv/projects/app',
      connection: A_CONNECTION,
      cols: 80,
      rows: 24,
    });

    pty.handles[0]?.emitExit({ code: null, signal: 'SIGHUP' });

    expect(broadcaster.published).toEqual([
      {
        terminalId: terminal.id.value,
        event: {
          type: 'terminal.exited',
          payload: {
            terminalId: terminal.id.value,
            code: null,
            signal: 'SIGHUP',
            reason: 'processExited',
          },
        },
      },
    ]);
  });
  describe('the trail — B-12, D-03', () => {
    const OPEN = { folder: '/srv/projects/app', connection: A_CONNECTION, cols: 80, rows: 24 };

    it('writes terminal.opened before the spawn, with who, where, which shell and from where — S-100', async () => {
      const { useCase, pty, writer } = setUp();
      let spawnedBeforeTrail: boolean | null = null;
      const spawn = pty.start.bind(pty);
      pty.start = (options) => {
        spawnedBeforeTrail ??= writer.written.length === 0;
        return spawn(options);
      };

      const { terminal } = await useCase.execute({ principal: principal(), ...OPEN });

      expect(spawnedBeforeTrail).toBe(false);
      expect(writer.written).toEqual([
        {
          userId: OWNER,
          kind: 'terminal.opened',
          subjectId: terminal.id.value,
          subjectLabel: '/srv/projects/app',
          details: {
            folder: '/srv/projects/app',
            profile: 'zsh',
            shell: '/bin/zsh',
            cols: 80,
            rows: 24,
            connectionId: 'conn-1',
            clientKind: 'web',
            address: '127.0.0.1',
          },
          at: NOW,
        },
      ]);
    });

    it('opens nothing when the trail is down, and frees the slot — S-101', async () => {
      const { useCase, pty, writer, registry } = setUp();
      writer.failWith(new Error('database down'));

      await expect(useCase.execute({ principal: principal(), ...OPEN })).rejects.toThrow(
        'database down',
      );
      expect(pty.spawned).toHaveLength(0);
      expect(registry.countTotal).toBe(0);
    });

    it('closes the trail with spawnFailed when the shell cannot start, and keeps no entry — S-52', async () => {
      const { useCase, pty, writer, registry } = setUp();
      pty.refuseWith(new Error('ENOENT'));

      await expect(useCase.execute({ principal: principal(), ...OPEN })).rejects.toThrow(
        TerminalSpawnFailedError,
      );
      await Promise.resolve();

      expect(writer.kinds()).toEqual(['terminal.opened', 'terminal.closed']);
      expect(writer.written[1]?.details).toMatchObject({ reason: 'spawnFailed', code: null });
      expect(registry.countTotal).toBe(0);
    });

    it('closes the trail once, with duration, code, signal, reason and the bytes counted — S-102', async () => {
      const { useCase, pty, writer, clock } = setUp();
      const { terminal } = await useCase.execute({ principal: principal(), ...OPEN });

      pty.handles[0]?.emitData('héllo\n');
      terminal.recordInput(NOW, 4);
      clock.advance(90_000);
      pty.handles[0]?.emitExit({ code: null, signal: 'SIGHUP' });
      await Promise.resolve();

      const closings = writer.written.filter((command) => command.kind === 'terminal.closed');
      expect(closings).toHaveLength(1);
      expect(closings[0]?.details).toEqual({
        durationMs: 90_000,
        code: null,
        signal: 'SIGHUP',
        reason: 'processExited',
        bytesIn: 4,
        bytesOut: 7,
      });
    });

    it('keeps the reason an earlier ending fixed — the trail of a closed terminal says closedByUser', async () => {
      const { useCase, pty, writer } = setUp();
      const { terminal } = await useCase.execute({ principal: principal(), ...OPEN });

      terminal.exitWith({ code: null, signal: null, reason: 'closedByUser' });
      pty.handles[0]?.emitExit({ code: 0, signal: null });
      await Promise.resolve();

      expect(writer.written.at(-1)?.details).toMatchObject({ reason: 'closedByUser', code: 0 });
    });

    it('reports a closing the trail refused, and the terminal ends all the same — S-103', async () => {
      const { useCase, pty, writer, reporter, broadcaster } = setUp();
      const { terminal } = await useCase.execute({ principal: principal(), ...OPEN });
      writer.failWith(new Error('database down'));

      pty.handles[0]?.emitExit({ code: 0, signal: null });
      await new Promise((resolve) => setImmediate(resolve));

      expect(terminal.isExited).toBe(true);
      expect(broadcaster.published.at(-1)?.event.type).toBe('terminal.exited');
      expect(reporter.failures).toEqual([
        { error: new Error('database down'), terminalId: terminal.id.value },
      ]);
    });
  });

  describe('the profile — B-14', () => {
    it('asks the resolver for the named profile, after the guards — S-112', async () => {
      const { useCase, profiles, allowlist } = setUp();

      await useCase.execute({
        principal: principal(),
        connection: A_CONNECTION,
        folder: '/srv/projects/app',
        profile: 'fish',
        cols: 80,
        rows: 24,
      });
      allowlist.deny(OWNER.value);
      await expect(
        useCase.execute({
          principal: principal(),
          connection: A_CONNECTION,
          folder: '/srv/projects/app',
          profile: 'nu',
          cols: 80,
          rows: 24,
        }),
      ).rejects.toThrow(TerminalDisabledError);

      expect(profiles.asked).toEqual(['fish']);
    });
  });
});
