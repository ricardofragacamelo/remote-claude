import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { terminalDetachHandler } from '@adapter/inbound/ws/terminal/terminal-detach.gateway-handler';
import type { DetachTerminalCommand, DetachTerminalUseCase } from '@application/terminal';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { TERMINAL_ID } from '../../../../../support/builders/terminal.builder';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'terminal.detach',
    ts: '2026-11-26T12:00:00.000Z',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

describe('terminal.detach — plan 12, S-141', () => {
  it('detaches this connection, and acks command.accepted', async () => {
    const commands: DetachTerminalCommand[] = [];
    const useCase = {
      execute: (command: DetachTerminalCommand) => {
        commands.push(command);
      },
    } as unknown as DetachTerminalUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID }), connectionId: 'c7' });

    const outcome = await terminalDetachHandler(useCase).handle(context);
    outcome.publish();

    expect(outcome.ack).toEqual({
      type: 'command.accepted',
      payload: { command: 'terminal.detach' },
    });
    expect(commands).toEqual([
      { userId: context.userId, terminalId: TERMINAL_ID, connectionId: 'c7' },
    ]);
  });

  it('refuses a frame missing terminalId', async () => {
    const useCase = { execute: () => undefined } as unknown as DetachTerminalUseCase;

    await expect(
      terminalDetachHandler(useCase).handle(aWsContext({ frame: frame({}) })),
    ).rejects.toThrow(InputValidationError);
  });
});
