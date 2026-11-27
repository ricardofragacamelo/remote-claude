import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { terminalCloseHandler } from '@adapter/inbound/ws/terminal/terminal-close.gateway-handler';
import type { CloseTerminalCommand, CloseTerminalUseCase } from '@application/terminal';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { TERMINAL_ID } from '../../../../../support/builders/terminal.builder';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'terminal.close',
    ts: '2026-11-20T12:00:00.000Z',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

describe('terminal.close — plan 12, S-75, F1 · B-10', () => {
  it('closes, and acks command.accepted — idempotent on the use case, not on this handler', async () => {
    const commands: CloseTerminalCommand[] = [];
    const useCase = {
      execute: (command: CloseTerminalCommand) => commands.push(command),
    } as unknown as CloseTerminalUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID }) });

    const outcome = await terminalCloseHandler(useCase).handle(context);

    expect(outcome.ack).toEqual({
      type: 'command.accepted',
      payload: { command: 'terminal.close' },
    });
    expect(commands).toEqual([{ userId: context.userId, terminalId: TERMINAL_ID }]);
  });

  it('refuses a frame missing terminalId', async () => {
    const useCase = { execute: () => undefined } as unknown as CloseTerminalUseCase;
    const context = aWsContext({ frame: frame({}) });

    await expect(terminalCloseHandler(useCase).handle(context)).rejects.toThrow(
      InputValidationError,
    );
  });
});
