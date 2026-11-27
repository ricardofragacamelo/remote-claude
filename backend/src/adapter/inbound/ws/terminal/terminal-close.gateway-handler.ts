import type { CloseTerminalUseCase } from '@application/terminal';
import { ContractCommandHandler } from '../contract-command.gateway-handler';
import type { WsCommandContext } from '../ws-command';
import { terminalSchemas } from './terminal-commands';

/** `terminal.close` — idempotent: closing one already gone is still `command.accepted` (S-75). */
export function terminalCloseHandler(
  close: CloseTerminalUseCase,
): ContractCommandHandler<{ terminalId: string }> {
  return new ContractCommandHandler(
    'terminal.close',
    terminalSchemas.close,
    (command, context: WsCommandContext) =>
      close.execute({ userId: context.userId, terminalId: command.terminalId }),
  );
}
