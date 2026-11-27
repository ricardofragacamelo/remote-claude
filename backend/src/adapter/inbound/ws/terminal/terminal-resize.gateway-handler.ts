import type { ResizeTerminalUseCase } from '@application/terminal';
import { ContractCommandHandler } from '../contract-command.gateway-handler';
import type { WsCommandContext } from '../ws-command';
import { terminalSchemas } from './terminal-commands';

/** `terminal.resize` — follows the panel's own resize of the PTY (plan 12, S-74, F1 · B-10). */
export function terminalResizeHandler(
  resize: ResizeTerminalUseCase,
): ContractCommandHandler<{ terminalId: string; cols: number; rows: number }> {
  return new ContractCommandHandler(
    'terminal.resize',
    terminalSchemas.resize,
    (command, context: WsCommandContext) => {
      resize.execute({
        userId: context.userId,
        terminalId: command.terminalId,
        cols: command.cols,
        rows: command.rows,
      });
    },
  );
}
