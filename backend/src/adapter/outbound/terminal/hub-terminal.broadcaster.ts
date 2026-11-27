import { Inject, Injectable } from '@nestjs/common';

import type { TerminalBroadcastEvent, TerminalBroadcaster } from '@application/terminal';
import type { TerminalId } from '@domain/terminal';
import { TerminalHub } from '@infra/websocket/terminal-hub';

/**
 * The broadcaster, over the terminal hub.
 *
 * Same reasoning as `HubSessionBroadcaster`: the hub is transport (`infrastructure/websocket/`),
 * the use cases are `application/`, and this is the one adapter that lets the arrow point the
 * right way.
 */
@Injectable()
export class HubTerminalBroadcaster implements TerminalBroadcaster {
  constructor(@Inject(TerminalHub) private readonly hub: TerminalHub) {}

  publish(terminalId: TerminalId, event: TerminalBroadcastEvent): void {
    this.hub.publish(terminalId.value, event);
  }

  currentSeq(terminalId: TerminalId): number {
    return this.hub.currentSeq(terminalId.value);
  }

  bufferedBytes(terminalId: TerminalId): number {
    return this.hub.bufferedBytes(terminalId.value);
  }

  watcherOf(terminalId: TerminalId): string | null {
    return this.hub.watcherOf(terminalId.value);
  }

  release(terminalId: TerminalId, connectionId: string): void {
    this.hub.detach(terminalId.value, connectionId);
  }
}
