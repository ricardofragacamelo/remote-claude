import type { LogBatch, LogFollowResetReason, LogFollowSink } from '@application/diagnostics';
import type { Logger } from '@shared/logging/logger';
import { EndableStream } from '../numbered-stream';
import type { StreamTransport } from '../numbered-stream';

/**
 * Past this many bytes queued on a socket, a follow of the log stops sending to it and owes a `gap`
 * (plan 18, R-08) — a megabyte, the bound the folders watched on the same socket fall behind at.
 */
export const LOG_FOLLOW_MAX_BUFFERED_BYTES = 1024 * 1024;

/** What the sinks of every connection share. */
export interface LogFollowTransport extends StreamTransport {
  readonly logger: Logger;
  readonly maxBufferedBytes: number;
}

/**
 * The stream of one follow of the backend's log, on one socket (plan 18, B-36).
 *
 * **`seq` is the `followId`'s**, from 1, and no session's — the frame carries no `sessionId`, and
 * there is no replay: a reconnect follows again. Its log says the `followId`, how many lines went and
 * the `gap` — **never the lines** (R-02, S-25), which the gateway's own `ws.outbound` also leaves as a
 * count.
 */
export class SocketLogFollowSink extends EndableStream implements LogFollowSink {
  constructor(
    connectionId: string,
    private readonly logTransport: LogFollowTransport,
  ) {
    super(connectionId, logTransport);
  }

  behind(): boolean {
    return this.bufferedBytes > this.logTransport.maxBufferedBytes;
  }

  appended(followId: string, batch: LogBatch): void {
    const seq = this.send('diag.logs.appended', {
      followId,
      entries: batch.entries,
      lastCursor: batch.lastCursor,
      ...(batch.gap > 0 ? { gap: batch.gap } : {}),
    });

    if (seq === null) {
      return;
    }

    this.logTransport.logger.debug(
      {
        op: 'diag.logs.follow',
        layer: 'adapter',
        connectionId: this.connectionId,
        followId,
        seq,
        lines: batch.entries.length,
        gap: batch.gap,
      },
      'log lines sent',
    );
  }

  reset(followId: string, reason: LogFollowResetReason): void {
    const seq = this.send('diag.logs.reset', { followId, reason });

    this.logTransport.logger.info(
      {
        op: 'diag.logs.follow',
        layer: 'adapter',
        connectionId: this.connectionId,
        followId,
        seq,
        reason,
      },
      'log follow reset',
    );
  }
}

/** Opens one sink per follow, over the transport every connection shares. */
export class SocketLogFollowSinks {
  constructor(private readonly transport: LogFollowTransport) {}

  open(connectionId: string): SocketLogFollowSink {
    return new SocketLogFollowSink(connectionId, this.transport);
  }
}
