import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { TerminalNotFoundError } from '@domain/terminal';
import {
  CLOSE_TERMINAL_KILL_AFTER_MS,
  CloseTerminalUseCase,
  TerminalRegistry,
} from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';

const OWNER = UserId.create('auth|owner');

describe('CloseTerminalUseCase — plan 12, F1 · B-09', () => {
  it('ends the terminal as closedByUser, asks the PTY to end, and disposes the mirror', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const handle = new FakePtyHandle();
    const mirror = new FakeTerminalMirror();
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add({ terminal, handle, mirror }, OWNER);
    const broadcaster = new FakeTerminalBroadcaster();
    const useCase = new CloseTerminalUseCase(registry, broadcaster);

    const closed = useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID });

    expect(broadcaster.published).toEqual([]);
    closed?.afterAck();
    expect(broadcaster.published).toEqual([
      {
        terminalId: TERMINAL_ID,
        event: {
          type: 'terminal.exited',
          payload: { terminalId: TERMINAL_ID, code: null, reason: 'closedByUser' },
        },
      },
    ]);
    expect(terminal.isExited).toBe(true);
    expect(terminal.exit).toEqual({ code: null, signal: null, reason: 'closedByUser' });
    expect(handle.closeCalls).toEqual([CLOSE_TERMINAL_KILL_AFTER_MS]);
    expect(mirror.disposed).toBe(true);
  });

  it('closing twice is command.accepted both times, and the PTY is only asked once — S-75', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const handle = new FakePtyHandle();
    registry.add(
      { terminal: aTerminal({ ownerId: OWNER.value }), handle, mirror: new FakeTerminalMirror() },
      OWNER,
    );
    const useCase = new CloseTerminalUseCase(registry, new FakeTerminalBroadcaster());

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID });
    expect(useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID })).toBeUndefined();

    expect(handle.closeCalls).toHaveLength(1);
  });

  it('throws TerminalNotFoundError for an id nothing holds', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const useCase = new CloseTerminalUseCase(registry, new FakeTerminalBroadcaster());

    expect(() => useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID })).toThrow(
      TerminalNotFoundError,
    );
  });
});
