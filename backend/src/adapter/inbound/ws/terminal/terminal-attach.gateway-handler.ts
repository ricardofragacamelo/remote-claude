import type { AttachTerminalUseCase } from '@application/terminal';
import type { TerminalHub } from '@infra/websocket/terminal-hub';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';
import { commandAndCaller } from './principal-of-context';
import { terminalSchemas } from './terminal-commands';

/**
 * `terminal.attach` — reattaches to a terminal already running (plan 12, D-07, F1 · B-10).
 *
 * `takeOver` runs in `publish()`, after the ack: evicting the previous watcher is a consequence of
 * the reattach succeeding, never something that happens before that is known — an
 * `AttachTerminalUseCase` that throws (step-up, not found) must not have taken the terminal from
 * anybody.
 */
export class TerminalAttachHandler implements WsCommandHandler {
  readonly type = 'terminal.attach';

  constructor(
    private readonly attachTerminal: AttachTerminalUseCase,
    private readonly hub: TerminalHub,
  ) {}

  async handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    const { command, ...caller } = commandAndCaller(context, terminalSchemas.attach);

    const attached = await this.attachTerminal.execute({
      ...caller,
      terminalId: command.terminalId,
    });

    return {
      ack: {
        type: 'terminal.attached',
        payload: {
          terminalId: attached.terminal.id.value,
          cols: attached.terminal.cols,
          rows: attached.terminal.rows,
          snapshot: attached.snapshot,
          seq: attached.seq,
        },
      },
      then: [],
      publish: () => {
        this.hub.takeOver(command.terminalId, context.connectionId);
      },
    };
  }
}
