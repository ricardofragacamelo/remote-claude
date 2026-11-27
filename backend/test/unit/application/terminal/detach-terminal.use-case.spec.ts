import { describe, expect, it } from 'vitest';

import { DetachTerminalUseCase, TerminalRegistry } from '@application/terminal';
import { UserId } from '@domain/auth';
import { TerminalNotFoundError } from '@domain/terminal';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';

const OWNER = UserId.create('auth|owner');
const NOW = new Date('2026-11-26T12:00:00.000Z');

function setUp() {
  const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  const broadcaster = new FakeTerminalBroadcaster();
  const terminal = aTerminal({ ownerId: OWNER.value });
  terminal.moveTo('running');
  registry.add({ terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() }, OWNER);
  broadcaster.setWatcher(TERMINAL_ID, 'c1');
  const useCase = new DetachTerminalUseCase(registry, broadcaster, new FixedClock(NOW));
  return { registry, broadcaster, terminal, useCase };
}

describe('DetachTerminalUseCase — plan 12, B-18, S-141', () => {
  it('stops this connection watching, and starts the grace — the terminal keeps running', () => {
    const { broadcaster, terminal, useCase } = setUp();

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, connectionId: 'c1' });

    expect(broadcaster.watcherOf(terminal.id)).toBeNull();
    expect(terminal.status).toBe('detached');
    expect(terminal.isDetachedFor(0, NOW)).toBe(true);
    expect(terminal.isExited).toBe(false);
  });

  it('never takes the terminal from the window that watches it now, and repeating changes nothing', () => {
    const { broadcaster, terminal, useCase } = setUp();

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, connectionId: 'c2' });

    expect(broadcaster.watcherOf(terminal.id)).toBe('c1');
    expect(terminal.status).toBe('running');
  });

  it("refuses somebody else's terminal as if it did not exist", () => {
    const { useCase } = setUp();

    expect(() =>
      useCase.execute({
        userId: UserId.create('auth|stranger'),
        terminalId: TERMINAL_ID,
        connectionId: 'c1',
      }),
    ).toThrow(TerminalNotFoundError);
  });
});
