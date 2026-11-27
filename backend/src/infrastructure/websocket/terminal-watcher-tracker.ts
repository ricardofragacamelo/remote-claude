import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';

import { CLOCK } from '@application/shared';
import type { Clock } from '@domain/shared';
import { TerminalId } from '@domain/terminal';
import { TerminalRegistry } from '@application/terminal';
import { ConnectionRegistry } from './connection-registry';
import { TerminalHub } from './terminal-hub';

/**
 * Turns "a connection left" into "a terminal lost its watcher" — D-06, B-11.
 *
 * `TerminalHub` cannot do this itself: it lives in `WebsocketModule`, which `TerminalModule`
 * imports, so it may not depend on `TerminalRegistry` without a cycle. This sits one level up,
 * composed by `TerminalModule`, with both.
 *
 * Exactly one connection ever watches a given terminal (D-07), so a connection leaving never
 * leaves a terminal with "one watcher fewer" — it always goes straight to zero, which is the
 * domain's `detached` status: the shell keeps running, and the detach-grace sweep
 * (`ReapTerminalsUseCase`) is what ends it if nobody comes back in time.
 *
 * A reattach **elsewhere** (`TerminalHub.takeOver`) is not this: the evicted connection never
 * leaves the registry over it, so this tracker never sees it, and the terminal goes straight from
 * one watcher to another without ever being `detached` — correctly, since somebody is still
 * watching throughout.
 */
@Injectable()
export class TerminalWatcherTracker implements OnApplicationBootstrap, OnModuleDestroy {
  private unsubscribe: (() => void) | null = null;

  constructor(
    @Inject(ConnectionRegistry) private readonly connections: ConnectionRegistry,
    @Inject(TerminalHub) private readonly hub: TerminalHub,
    @Inject(TerminalRegistry) private readonly registry: TerminalRegistry,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    this.unsubscribe = this.connections.onRemoved((connectionId) => {
      this.connectionRemoved(connectionId);
    });
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /** Exposed for a test to drive directly, without opening a real socket. */
  connectionRemoved(connectionId: string): void {
    for (const terminalId of this.hub.watchedBy(connectionId)) {
      this.hub.detach(terminalId, connectionId);

      const live = this.registry.find(TerminalId.create(terminalId));
      live?.terminal.detach(this.clock.now());
    }
  }
}
