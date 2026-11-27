import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { TerminalNotFoundError } from '@domain/terminal';
import { TerminalRegistry, WriteTerminalInputUseCase } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { aTerminal, STARTED_AT, TERMINAL_ID } from '../../../support/builders/terminal.builder';

const OWNER = UserId.create('auth|owner');
const OTHER = UserId.create('auth|other');
const NOW = new Date(STARTED_AT.getTime() + 60_000);

describe('WriteTerminalInputUseCase — plan 12, F1 · B-09', () => {
  it("writes the keystrokes to the caller's own terminal", () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const handle = new FakePtyHandle();
    registry.add(
      { terminal: aTerminal({ ownerId: OWNER.value }), handle, mirror: new FakeTerminalMirror() },
      OWNER,
    );
    const useCase = new WriteTerminalInputUseCase(registry, new FixedClock(NOW));

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, data: 'ls -la\n' });

    expect(handle.writes).toEqual(['ls -la\n']);
  });

  it('records the write as human input — resets the idle TTL (D-06, S-92)', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    const useCase = new WriteTerminalInputUseCase(registry, new FixedClock(NOW));

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, data: 'x' });

    expect(terminal.lastInputAt).toEqual(NOW);
    expect(terminal.isIdleFor(0, NOW)).toBe(true);
    expect(terminal.isIdleFor(1, NOW)).toBe(false);
  });

  it('throws TerminalNotFoundError for an id nothing holds', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const useCase = new WriteTerminalInputUseCase(registry, new FixedClock(NOW));

    expect(() => useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, data: 'x' })).toThrow(
      TerminalNotFoundError,
    );
  });

  it("throws TerminalNotFoundError for somebody else's terminal", () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    registry.add(
      {
        terminal: aTerminal({ ownerId: OTHER.value }),
        handle: new FakePtyHandle(),
        mirror: new FakeTerminalMirror(),
      },
      OTHER,
    );
    const useCase = new WriteTerminalInputUseCase(registry, new FixedClock(NOW));

    expect(() => useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, data: 'x' })).toThrow(
      TerminalNotFoundError,
    );
  });

  it('throws TerminalNotFoundError for a terminal that already exited — S-72', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    terminal.exitWith({ code: 0, signal: null, reason: 'processExited' });
    const useCase = new WriteTerminalInputUseCase(registry, new FixedClock(NOW));

    expect(() => useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, data: 'x' })).toThrow(
      TerminalNotFoundError,
    );
  });
});
