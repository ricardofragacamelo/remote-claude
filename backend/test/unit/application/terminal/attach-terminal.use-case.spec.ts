import { describe, expect, it } from 'vitest';

import { StepUpRequiredError, UserId } from '@domain/auth';
import type { Principal } from '@domain/auth';
import {
  TerminalDisabledError,
  TerminalNotFoundError,
  TerminalWebOnlyError,
} from '@domain/terminal';
import { AttachTerminalUseCase, TerminalRegistry } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FakeTerminalAllowlist } from '../../../support/fakes/fake-terminal-allowlist';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';
import { A_CONNECTION, aRecordingTrail } from '../../../support/fakes/recording-terminal-trail';

const WEB_CLIENT_ID = 'remote-claude-web';
const WINDOW_MS = 5 * 60_000;
const NOW = new Date('2026-11-20T12:00:00.000Z');
const OWNER = UserId.create('auth|owner');
const OTHER = UserId.create('auth|other');

function principal(overrides: Partial<Principal> = {}): Principal {
  return {
    userId: OWNER,
    clientId: WEB_CLIENT_ID,
    installId: null,
    authTime: NOW,
    ...overrides,
  };
}

function setUp() {
  const allowlist = new FakeTerminalAllowlist();
  const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  const broadcaster = new FakeTerminalBroadcaster();
  const clock = new FixedClock(NOW);
  const { trail, writer } = aRecordingTrail(clock);
  const window = { stepUpWindowMs: WINDOW_MS };
  const useCase = new AttachTerminalUseCase(
    allowlist,
    registry,
    broadcaster,
    clock,
    WEB_CLIENT_ID,
    window,
    trail,
  );

  return { allowlist, registry, broadcaster, useCase, writer, window };
}

describe('AttachTerminalUseCase — plan 12, F1 · B-10', () => {
  it("answers the caller's own terminal, its screen and its stream position", async () => {
    const { registry, broadcaster, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    const mirror = new FakeTerminalMirror();
    registry.add({ terminal, handle: new FakePtyHandle(), mirror }, OWNER);
    broadcaster.publish(terminal.id, { type: 'terminal.output', payload: {} });
    broadcaster.publish(terminal.id, { type: 'terminal.output', payload: {} });

    const result = await useCase.execute({
      principal: principal(),
      terminalId: TERMINAL_ID,
      connection: A_CONNECTION,
    });

    expect(result.terminal).toBe(terminal);
    expect(result.snapshot).toBe(await mirror.snapshot());
    expect(result.seq).toBe(2);
  });

  it('refuses when the terminal is off for this user — S-40', async () => {
    const { registry, allowlist, useCase } = setUp();
    allowlist.deny(OWNER.value);
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    await expect(
      useCase.execute({
        principal: principal(),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow(TerminalDisabledError);
  });

  it('refuses a request that did not come from the web', async () => {
    const { registry, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    await expect(
      useCase.execute({
        principal: principal({ clientId: 'remote-claude-mobile', installId: 'device-1' }),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow(TerminalWebOnlyError);
  });

  it('refuses a step-up gone stale', async () => {
    const { registry, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    await expect(
      useCase.execute({
        principal: principal({ authTime: null }),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow(StepUpRequiredError);
  });

  it('throws TerminalNotFoundError for an id nothing holds', async () => {
    const { useCase } = setUp();

    await expect(
      useCase.execute({
        principal: principal(),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow(TerminalNotFoundError);
  });

  it("throws TerminalNotFoundError for somebody else's terminal", async () => {
    const { registry, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OTHER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OTHER,
    );

    await expect(
      useCase.execute({
        principal: principal(),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow(TerminalNotFoundError);
  });

  it('cancels the detach grace by moving back to running — S-90, S-99', async () => {
    const { registry, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    terminal.detach(NOW);
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    expect(terminal.status).toBe('detached');

    await useCase.execute({
      principal: principal(),
      terminalId: TERMINAL_ID,
      connection: A_CONNECTION,
    });

    expect(terminal.status).toBe('running');
    expect(terminal.isDetachedFor(0, new Date(NOW.getTime() + 999_999))).toBe(false);
  });

  it('throws TerminalNotFoundError for a terminal that already exited — S-72', async () => {
    const { registry, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    terminal.exitWith({ code: 0, signal: null, reason: 'processExited' });

    await expect(
      useCase.execute({
        principal: principal(),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow(TerminalNotFoundError);
  });
  it('records terminal.attached from a connection that is not the one watching, before answering — S-104', async () => {
    const { registry, broadcaster, useCase, writer } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    broadcaster.setWatcher(TERMINAL_ID, 'conn-old');

    await useCase.execute({
      principal: principal(),
      terminalId: TERMINAL_ID,
      connection: { connectionId: 'conn-new', clientKind: 'web', address: '10.0.0.7' },
    });

    expect(writer.written).toEqual([
      {
        userId: OWNER,
        kind: 'terminal.attached',
        subjectId: TERMINAL_ID,
        subjectLabel: terminal.folder.value,
        details: { connectionId: 'conn-new', clientKind: 'web', address: '10.0.0.7' },
        at: NOW,
      },
    ]);
  });

  it('records nothing when the watching connection attaches again — S-88', async () => {
    const { registry, broadcaster, useCase, writer } = setUp();
    registry.add(
      {
        terminal: aTerminal({ ownerId: OWNER.value }),
        handle: new FakePtyHandle(),
        mirror: new FakeTerminalMirror(),
      },
      OWNER,
    );
    broadcaster.setWatcher(TERMINAL_ID, A_CONNECTION.connectionId);

    await useCase.execute({
      principal: principal(),
      terminalId: TERMINAL_ID,
      connection: A_CONNECTION,
    });

    expect(writer.written).toEqual([]);
  });

  it('refuses the reattach when the trail is down — no trail, no takeover', async () => {
    const { registry, useCase, writer } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    writer.failWith(new Error('database down'));

    await expect(
      useCase.execute({
        principal: principal(),
        terminalId: TERMINAL_ID,
        connection: A_CONNECTION,
      }),
    ).rejects.toThrow('database down');
  });

  it('reads the step-up window in force on every attach — ADR-033', async () => {
    const { registry, useCase, window } = setUp();
    registry.add(
      {
        terminal: aTerminal({ ownerId: OWNER.value }),
        handle: new FakePtyHandle(),
        mirror: new FakeTerminalMirror(),
      },
      OWNER,
    );
    const command = {
      principal: principal({ authTime: new Date(NOW.getTime() - 2 * 60_000) }),
      terminalId: TERMINAL_ID,
      connection: A_CONNECTION,
    };

    window.stepUpWindowMs = 60_000;

    await expect(useCase.execute(command)).rejects.toThrow(StepUpRequiredError);

    window.stepUpWindowMs = WINDOW_MS;

    await expect(useCase.execute(command)).resolves.toMatchObject({ seq: 0 });
  });
});
