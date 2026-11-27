import type { TerminalRegistry, WriteTerminalInputUseCase } from '@application/terminal';
import { TerminalId, TerminalLockedError } from '@domain/terminal';
import type { TerminalHub } from '@infra/websocket/terminal-hub';
import { ContractCommandHandler } from '../contract-command.gateway-handler';
import type { WsCommandContext } from '../ws-command';
import { terminalSchemas } from './terminal-commands';

/**
 * `terminal.input` — keystrokes for a terminal's shell (plan 12, D-07, F1 · B-10).
 *
 * `TERMINAL_LOCKED` for a connection a reattach elsewhere displaced: the terminal is reachable (it
 * is this caller's, still running), it just is not this connection's to type into right now — the
 * one difference from a plain `TERMINAL_NOT_FOUND`, which is why ownership is checked (through the
 * registry, `requireLive`) **before** the lock — a terminal that is not this caller's at all is
 * never answered `TERMINAL_LOCKED`, which would confirm that a terminal of somebody else exists.
 */
export function terminalInputHandler(
  writeInput: WriteTerminalInputUseCase,
  registry: TerminalRegistry,
  hub: TerminalHub,
): ContractCommandHandler<{ terminalId: string; data: string }> {
  return new ContractCommandHandler(
    'terminal.input',
    terminalSchemas.input,
    (command, context: WsCommandContext) => {
      registry.requireLive(TerminalId.create(command.terminalId), context.userId);

      if (!hub.isCurrentWatcher(command.terminalId, context.connectionId)) {
        throw new TerminalLockedError();
      }

      writeInput.execute({
        userId: context.userId,
        terminalId: command.terminalId,
        data: command.data,
      });
    },
  );
}
