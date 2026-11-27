import { Inject, Injectable } from '@nestjs/common';

import { OpenTerminalUseCase } from '@application/terminal';
import { TerminalHub } from '@infra/websocket/terminal-hub';
import { toTerminalPayload } from '../../terminal.payload';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';
import { commandAndCaller } from './principal-of-context';
import { terminalSchemas } from './terminal-commands';

/**
 * `terminal.open` — opens a shell in the open folder (plan 12, F1 · B-10).
 *
 * Answered with `terminal.opened` itself, not a separate event: the id is minted here, and the
 * caller needs it before `terminal.output` can mean anything. The live stream that follows is
 * published independently, by `OpenTerminalUseCase` through the broadcaster — not by this
 * handler's own `publish()`, whose only task is making the opening connection the terminal's one
 * watcher (D-07), same as `terminal.attach` does for a reattach.
 */
@Injectable()
export class TerminalOpenHandler implements WsCommandHandler {
  readonly type = 'terminal.open';

  constructor(
    @Inject(OpenTerminalUseCase) private readonly openTerminal: OpenTerminalUseCase,
    @Inject(TerminalHub) private readonly hub: TerminalHub,
  ) {}

  async handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    const { command, ...caller } = commandAndCaller(context, terminalSchemas.open);

    const { terminal } = await this.openTerminal.execute({
      ...caller,
      folder: command.folder,
      ...(command.profile === undefined ? {} : { profile: command.profile }),
      cols: command.cols,
      rows: command.rows,
    });

    return {
      ack: { type: 'terminal.opened', payload: { ...toTerminalPayload(terminal) } },
      then: [],
      publish: () => {
        this.hub.takeOver(terminal.id.value, context.connectionId);
      },
    };
  }
}
