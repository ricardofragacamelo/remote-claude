import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { terminalResizeHandler } from '@adapter/inbound/ws/terminal/terminal-resize.gateway-handler';
import type { ResizeTerminalCommand, ResizeTerminalUseCase } from '@application/terminal';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { TERMINAL_ID } from '../../../../../support/builders/terminal.builder';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'terminal.resize',
    ts: '2026-11-20T12:00:00.000Z',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

describe('terminal.resize — plan 12, S-74, F1 · B-10', () => {
  it('resizes, and acks command.accepted', async () => {
    const commands: ResizeTerminalCommand[] = [];
    const useCase = {
      execute: (command: ResizeTerminalCommand) => commands.push(command),
    } as unknown as ResizeTerminalUseCase;
    const context = aWsContext({
      frame: frame({ terminalId: TERMINAL_ID, cols: 120, rows: 40 }),
    });

    const outcome = await terminalResizeHandler(useCase).handle(context);

    expect(outcome.ack).toEqual({
      type: 'command.accepted',
      payload: { command: 'terminal.resize' },
    });
    expect(commands).toEqual([
      { userId: context.userId, terminalId: TERMINAL_ID, cols: 120, rows: 40 },
    ]);
  });

  it('refuses rows below the floor', async () => {
    const useCase = { execute: () => undefined } as unknown as ResizeTerminalUseCase;
    const context = aWsContext({ frame: frame({ terminalId: TERMINAL_ID, cols: 80, rows: 0 }) });

    await expect(terminalResizeHandler(useCase).handle(context)).rejects.toThrow(
      InputValidationError,
    );
  });
});
