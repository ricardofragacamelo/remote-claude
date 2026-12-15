import { z } from 'zod';

import type { Logger } from '@shared/logging/logger';
import { ContractCommandHandler } from './contract-command.gateway-handler';
import { NumberedStream } from './numbered-stream';
import type { StreamTransport } from './numbered-stream';

/**
 * One numbered stream per connection, shared by every watch it holds — the runs of plan 32 and the
 * conversations of the assistant of plan 39 keep the same rule, written once here.
 */
export class WatchStreams {
  private readonly streams = new Map<string, NumberedStream>();

  constructor(private readonly transport: StreamTransport) {}

  /** The stream of [connectionId], opened at its first watch. */
  open(connectionId: string): void {
    if (!this.streams.has(connectionId)) {
      this.streams.set(connectionId, new NumberedStream(connectionId, this.transport));
    }
  }

  of(connectionId: string): NumberedStream | undefined {
    return this.streams.get(connectionId);
  }

  close(connectionId: string): void {
    this.streams.delete(connectionId);
  }
}

/** What an unwatch command carries: the watch it lets go of. */
export const unwatchSchema = z.object({ watchId: z.string().min(1).max(128) });

/**
 * `<subject>.unwatch { watchId }`: idempotent — a watch already gone is acknowledged all the same —,
 * logged with whether the watch was there.
 */
export function unwatchHandler(
  type: string,
  unwatch: (connectionId: string, watchId: string) => boolean,
  log: { readonly logger: Logger; readonly op: string; readonly message: string },
): ContractCommandHandler<z.infer<typeof unwatchSchema>> {
  return new ContractCommandHandler(type, unwatchSchema, (command, context) => {
    const known = unwatch(context.connectionId, command.watchId);
    log.logger.debug(
      {
        op: log.op,
        layer: 'adapter',
        connectionId: context.connectionId,
        watchId: command.watchId,
        known,
      },
      log.message,
    );
  });
}
