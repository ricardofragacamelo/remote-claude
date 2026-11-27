import { Inject, Injectable } from '@nestjs/common';

import { LOGGER, type Logger } from '@shared/logging/logger';
import { ConnectionRegistry } from './connection-registry';
import { FrameBuilder } from './frame-builder';
import { SessionHub } from './session-hub';

/** What a caller asks the hub to publish, before `seq` is assigned. */
export interface TerminalEventDraft {
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * One terminal, one watcher — fan-out of exactly zero or one (D-07).
 *
 * Everything `SessionHub` keeps for a session lives here too, minus the ring buffer: a reattach is
 * not a replay, it is a new `terminal.attach` reading the headless mirror's snapshot
 * (`AttachTerminalUseCase`), so nothing of the stream is kept once sent. **The frame carries no
 * `sessionId`** — `FrameBuilder.build` simply never receives one — and `seq` is this terminal's
 * own, assigned here and nowhere else.
 */
@Injectable()
export class TerminalHub {
  private readonly sequences = new Map<string, number>();

  /** `terminalId` → the one `connectionId` currently watching it, if any. */
  private readonly current = new Map<string, string>();

  constructor(
    @Inject(ConnectionRegistry) private readonly registry: ConnectionRegistry,
    @Inject(FrameBuilder) private readonly frames: FrameBuilder,
    @Inject(SessionHub) private readonly hub: Pick<SessionHub, 'deliver'>,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** Whether `connectionId` is the one connection currently watching `terminalId` (D-07). */
  isCurrentWatcher(terminalId: string, connectionId: string): boolean {
    return this.current.get(terminalId) === connectionId;
  }

  /**
   * Every terminal `connectionId` currently watches — the reverse of {@link isCurrentWatcher}, for
   * whoever reacts to a connection leaving (B-11): one connection may watch several terminals (a
   * split panel, a second folder tab), and each loses its one watcher independently.
   */
  /** The connection that sees `terminalId` now, or `null` when none does. */
  watcherOf(terminalId: string): string | null {
    return this.current.get(terminalId) ?? null;
  }

  watchedBy(connectionId: string): string[] {
    return [...this.current.entries()]
      .filter(([, watcher]) => watcher === connectionId)
      .map(([terminalId]) => terminalId);
  }

  /** The `seq` an attach resumes from — the last one handed out, or `0` for a terminal never published to. */
  currentSeq(terminalId: string): number {
    return this.sequences.get(terminalId) ?? 0;
  }

  /** Bytes queued on the one watcher's socket — `0` with nobody watching (D-05's flow control). */
  bufferedBytes(terminalId: string): number {
    const watcher = this.current.get(terminalId);
    if (watcher === undefined) {
      return 0;
    }

    return this.registry.get(watcher)?.socket.bufferedAmount ?? 0;
  }

  /**
   * Numbers an event and sends it to whoever currently watches `terminalId`.
   *
   * Nobody watching is not an error: the mirror already has the bytes, and `terminal.output` with
   * nobody to read it is simply not delivered — a later `terminal.attach` catches up from the
   * snapshot, not from this call.
   */
  publish(terminalId: string, draft: TerminalEventDraft): void {
    const seq = (this.sequences.get(terminalId) ?? 0) + 1;
    this.sequences.set(terminalId, seq);

    const watcher = this.current.get(terminalId);
    if (watcher === undefined) {
      return;
    }

    const connection = this.registry.get(watcher);
    if (connection === null) {
      return;
    }

    this.hub.deliver(
      connection,
      this.frames.build({ kind: 'event', type: draft.type, payload: draft.payload, seq }),
    );
  }

  /**
   * `connectionId` becomes the one watcher of `terminalId` — reanexar **toma** (D-07).
   *
   * Whoever watched before, if anyone and if it is a different connection, is told
   * `terminal.detached { reason: 'attachedElsewhere' }` first: the eviction is never silent.
   */
  takeOver(terminalId: string, connectionId: string): void {
    const previous = this.current.get(terminalId);

    if (previous !== undefined && previous !== connectionId) {
      const connection = this.registry.get(previous);

      if (connection !== null) {
        this.hub.deliver(
          connection,
          this.frames.build({
            kind: 'event',
            type: 'terminal.detached',
            payload: { terminalId, reason: 'attachedElsewhere' },
          }),
        );
      }

      this.logger.debug(
        {
          op: 'terminal.attach',
          layer: 'infrastructure',
          terminalId,
          previousConnectionId: previous,
          connectionId,
        },
        'terminal watcher replaced',
      );
    }

    this.current.set(terminalId, connectionId);
  }

  /** Stops `connectionId` from being the watcher of `terminalId`, if it still is. Idempotent. */
  detach(terminalId: string, connectionId: string): void {
    if (this.current.get(terminalId) === connectionId) {
      this.current.delete(terminalId);
    }
  }

  /** Forgets everything kept for a terminal that is gone — called once it leaves the registry. */
  forget(terminalId: string): void {
    this.sequences.delete(terminalId);
    this.current.delete(terminalId);
  }
}
