import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { TerminalDimensionsInvalidError, TerminalNotFoundError } from '@domain/terminal';
import { ResizeTerminalUseCase, TerminalRegistry } from '@application/terminal';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';

const OWNER = UserId.create('auth|owner');

describe('ResizeTerminalUseCase — plan 12, F1 · B-09', () => {
  it('resizes the domain entity and forwards the new size to the PTY and the mirror', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const handle = new FakePtyHandle();
    const mirror = new FakeTerminalMirror();
    const terminal = aTerminal({ ownerId: OWNER.value, cols: 80, rows: 24 });
    registry.add({ terminal, handle, mirror }, OWNER);
    const useCase = new ResizeTerminalUseCase(registry);

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, cols: 120, rows: 40 });

    expect(terminal.cols).toBe(120);
    expect(terminal.rows).toBe(40);
    expect(handle.resizes).toEqual([{ cols: 120, rows: 40 }]);
    expect(mirror.resizes).toEqual([{ cols: 120, rows: 40 }]);
  });

  it('never forwards a resize to the same size — S-74', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const handle = new FakePtyHandle();
    const mirror = new FakeTerminalMirror();
    const terminal = aTerminal({ ownerId: OWNER.value, cols: 80, rows: 24 });
    registry.add({ terminal, handle, mirror }, OWNER);
    const useCase = new ResizeTerminalUseCase(registry);

    useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, cols: 80, rows: 24 });

    expect(handle.resizes).toHaveLength(0);
    expect(mirror.resizes).toHaveLength(0);
  });

  it('refuses dimensions past the ceiling before touching the terminal — S-26', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const handle = new FakePtyHandle();
    registry.add(
      { terminal: aTerminal({ ownerId: OWNER.value }), handle, mirror: new FakeTerminalMirror() },
      OWNER,
    );
    const useCase = new ResizeTerminalUseCase(registry);

    expect(() =>
      useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, cols: 501, rows: 24 }),
    ).toThrow(TerminalDimensionsInvalidError);
    expect(handle.resizes).toHaveLength(0);
  });

  it('throws TerminalNotFoundError for an id nothing holds', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const useCase = new ResizeTerminalUseCase(registry);

    expect(() =>
      useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, cols: 80, rows: 24 }),
    ).toThrow(TerminalNotFoundError);
  });

  it('throws TerminalNotFoundError for a terminal that already exited', () => {
    const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
    const terminal = aTerminal({ ownerId: OWNER.value });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    terminal.exitWith({ code: 0, signal: null, reason: 'processExited' });
    const useCase = new ResizeTerminalUseCase(registry);

    expect(() =>
      useCase.execute({ userId: OWNER, terminalId: TERMINAL_ID, cols: 80, rows: 24 }),
    ).toThrow(TerminalNotFoundError);
  });
});
