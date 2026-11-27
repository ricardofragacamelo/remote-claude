import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { ShutdownTerminalsUseCase, TerminalEnder, TerminalRegistry } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { aTerminal } from '../../../support/builders/terminal.builder';

const OWNER = UserId.create('auth|owner');

function setUp() {
  const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  const broadcaster = new FakeTerminalBroadcaster();
  const ender = new TerminalEnder(broadcaster);
  const useCase = new ShutdownTerminalsUseCase(registry, ender);
  return { registry, broadcaster, useCase };
}

describe('ShutdownTerminalsUseCase — plan 12, B-11', () => {
  it('announces terminal.exited { reason: shutdown } for every live terminal — S-94', () => {
    const { registry, broadcaster, useCase } = setUp();
    const a = aTerminal({ id: '01J0TRM789ABCDEFGHJKMNPQAA', ownerId: OWNER.value });
    const b = aTerminal({ id: '01J0TRM789ABCDEFGHJKMNPQBB', ownerId: OWNER.value });
    a.moveTo('running');
    b.moveTo('running');
    registry.add(
      { terminal: a, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    registry.add(
      { terminal: b, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    const announced = useCase.announce();

    expect(announced).toBe(2);
    expect(a.exit).toEqual({ code: null, signal: null, reason: 'shutdown' });
    expect(b.exit).toEqual({ code: null, signal: null, reason: 'shutdown' });
    expect(broadcaster.published).toHaveLength(2);
  });

  it('skips a terminal already over — never a second terminal.exited', () => {
    const { registry, broadcaster, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    expect(useCase.announce()).toBe(0);
    expect(broadcaster.published).toHaveLength(0);
  });

  it('releases every PTY still in the registry, exited or not — S-98', () => {
    const { registry, useCase } = setUp();
    const closed = aTerminal({ id: '01J0TRM789ABCDEFGHJKMNPQAA', ownerId: OWNER.value });
    closed.exitWith({ code: 0, signal: null, reason: 'closedByUser' });
    const closedHandle = new FakePtyHandle();
    registry.add(
      { terminal: closed, handle: closedHandle, mirror: new FakeTerminalMirror() },
      OWNER,
    );

    const running = aTerminal({ id: '01J0TRM789ABCDEFGHJKMNPQBB', ownerId: OWNER.value });
    running.moveTo('running');
    const runningHandle = new FakePtyHandle();
    registry.add(
      { terminal: running, handle: runningHandle, mirror: new FakeTerminalMirror() },
      OWNER,
    );

    const released = useCase.release();

    expect(released).toBe(2);
    expect(closedHandle.closeCalls).toHaveLength(1);
    expect(runningHandle.closeCalls).toHaveLength(1);
  });

  it('called twice does not double-end what the first call already announced — S-98', () => {
    const { registry, broadcaster, useCase } = setUp();
    registry.add(
      {
        terminal: aTerminal({ ownerId: OWNER.value }),
        handle: new FakePtyHandle(),
        mirror: new FakeTerminalMirror(),
      },
      OWNER,
    );

    useCase.announce();
    useCase.release();
    expect(() => {
      useCase.announce();
      useCase.release();
    }).not.toThrow();

    expect(broadcaster.published).toHaveLength(1);
  });
});
