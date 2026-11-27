import type { DetachTerminalUseCase } from '@application/terminal';
import { ContractCommandHandler } from '../contract-command.gateway-handler';
import type { WsCommandContext } from '../ws-command';
import { terminalSchemas } from './terminal-commands';

/** `terminal.detach` — this connection stops watching a terminal that keeps running (plan 12, S-141). */
export function terminalDetachHandler(
  detach: DetachTerminalUseCase,
): ContractCommandHandler<{ terminalId: string }> {
  return new ContractCommandHandler(
    'terminal.detach',
    terminalSchemas.detach,
    (command, context: WsCommandContext) => {
      detach.execute({
        userId: context.userId,
        terminalId: command.terminalId,
        connectionId: context.connectionId,
      });
    },
  );
}
