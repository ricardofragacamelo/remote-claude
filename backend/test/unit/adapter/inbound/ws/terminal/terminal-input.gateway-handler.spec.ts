import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { terminalInputHandler } from '@adapter/inbound/ws/terminal/terminal-input.gateway-handler';
import type {
  TerminalRegistry,
  WriteTerminalInputCommand,
  WriteTerminalInputUseCase,
} from '@application/terminal';
import { TerminalLockedError, TerminalNotFoundError } from '@domain/terminal';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { aTerminal, TERMINAL_ID } from '../../../../../support/builders/terminal.builder';
import { FakePtyHandle } from '../../../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../../../support/fakes/fake-terminal-mirror';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'terminal.input',
    ts: '2026-11-20T12:00:00.000Z',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

/** A `TerminalRegistry` stand-in: finds the one live terminal it was given, or throws. */
function fakeRegistry(live = true): TerminalRegistry {
  return {
    requireLive: () => {
      if (!live) {
        throw new TerminalNotFoundError();
      }
      return {
        terminal: aTerminal(),
        handle: new FakePtyHandle(),
        mirror: new FakeTerminalMirror(),
      };
    },
  } as unknown as TerminalRegistry;
}

function fakeHub(watching: boolean): { isCurrentWatcher: () => boolean } {
  return { isCurrentWatcher: () => watching };
}

describe('terminal.input — plan 12, D-07, F1 · B-10', () => {
  it("writes the caller's own data to the use case, and acks command.accepted", async () => {
    const commands: WriteTerminalInputCommand[] = [];
    const useCase = {
      execute: (command: WriteTerminalInputCommand) => commands.push(command),
    } as unknown as WriteTerminalInputUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID, data: 'ls\n' }) });

    const outcome = await terminalInputHandler(
      useCase,
      fakeRegistry(),
      fakeHub(true) as never,
    ).handle(context);

    expect(outcome.ack).toEqual({
      type: 'command.accepted',
      payload: { command: 'terminal.input' },
    });
    expect(commands).toEqual([{ userId: context.userId, terminalId: TERMINAL_ID, data: 'ls\n' }]);
  });

  it('refuses a frame missing data', async () => {
    const useCase = { execute: () => undefined } as unknown as WriteTerminalInputUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID }) });

    await expect(
      terminalInputHandler(useCase, fakeRegistry(), fakeHub(true) as never).handle(context),
    ).rejects.toThrow(InputValidationError);
  });

  it('throws TerminalNotFoundError for an id nothing holds, before ever asking the hub', async () => {
    const useCase = { execute: () => undefined } as unknown as WriteTerminalInputUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID, data: 'x' }) });

    await expect(
      terminalInputHandler(useCase, fakeRegistry(false), fakeHub(false) as never).handle(context),
    ).rejects.toThrow(TerminalNotFoundError);
  });

  it('throws TerminalLockedError once a reattach elsewhere displaced this connection — S-86', async () => {
    const useCase = { execute: () => undefined } as unknown as WriteTerminalInputUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID, data: 'x' }) });

    await expect(
      terminalInputHandler(useCase, fakeRegistry(true), fakeHub(false) as never).handle(context),
    ).rejects.toThrow(TerminalLockedError);
  });
});
