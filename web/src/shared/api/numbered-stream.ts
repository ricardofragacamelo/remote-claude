import type { Envelope } from '@remote-claude/contracts';

import { logger } from '@/shared/logging/logger';
import type { SubscriptionTransport } from './socket-subscriptions';

/**
 * A stream of the socket a screen keeps open — the decision box (plan 31, D-03), the runs of the
 * workflows (plan 32, B-35): asked for once the socket is ready, its frames numbered by `seq`, and no
 * replay. A hole in the numbering, or a stream asked again after the socket came back, says what the
 * screen holds is stale; the screen reads it again by its route.
 */
export interface NumberedStream {
  /** The command that opens it — also the `op` of its log lines. */
  readonly open: string;
  /** The command that ends it, and the field its id goes in. */
  readonly close: string;
  readonly idField: string;
  /** The id the server gave the stream, when [frame] is the answer to the request; else `null`. */
  acknowledgement(frame: Envelope): string | null;
  /** The id of the stream [frame] belongs to, when it is one of its events; else `null`. */
  eventOf(frame: Envelope): string | null;
  /** An event of the stream, in order. */
  onEvent(frame: Envelope): void;
  /** A frame was lost, or the stream was asked again: read again what is shown. */
  onStale(): void;
  /**
   * Whether the **first** opening says what is shown is stale too — for screens that read by their
   * route before the stream existed: a change between that read and the opening has no frame, and
   * without this it is never heard (plan 37, F5 — a run that failed in that gap stayed "running").
   */
  readonly staleOnOpen?: boolean;
  /** What the opening command carries — the conversation a watch is of (plan 39, B-17). */
  readonly payload?: Readonly<Record<string, unknown>>;
  /** The server refused to open it — what it watches is gone: nothing is asked again (S-87). */
  onRefused?(frame: Envelope): void;
}

/**
 * Opens [stream] on [transport] whenever it is ready — at once, and again when it comes back.
 *
 * @returns what ends the stream and stops listening
 */
export function openNumberedStream(
  stream: NumberedStream,
  transport: SubscriptionTransport,
): () => void {
  let asked: string | null = null;
  let id: string | null = null;
  let lastSeq = 0;
  let openedBefore = false;
  // Refused by the server: not asked again until the socket comes back (plan 39, S-87).
  let refused = false;
  // Stopped while the server had not answered yet: its answer is awaited only to end the stream.
  let ending = false;

  const ask = (): void => {
    id = null;
    lastSeq = 0;
    asked = transport.issue(stream.open, stream.payload ?? {});
    logger.debug({ op: stream.open }, 'numbered stream requested');
  };

  const close = (given: string): void => {
    transport.command(stream.close, { [stream.idField]: given });
    logger.debug({ op: stream.close }, 'numbered stream closed');
  };

  const acknowledged = (frame: Envelope): boolean => {
    if (frame.correlationId === asked && frame.kind === 'error' && stream.onRefused !== undefined) {
      // Refused: the stream is not open, and is not asked again until the socket comes back.
      asked = null;
      refused = true;
      logger.info({ op: stream.open, code: frame.payload?.['code'] }, 'numbered stream refused');
      stream.onRefused(frame);
      return true;
    }
    const given = frame.correlationId === asked ? stream.acknowledgement(frame) : null;
    if (given === null) {
      return false;
    }
    asked = null;
    id = given;
    if (openedBefore || stream.staleOnOpen === true) {
      stream.onStale();
    }
    openedBefore = true;
    return true;
  };

  const event = (frame: Envelope): void => {
    if (id === null || stream.eventOf(frame) !== id) {
      return;
    }
    const seq = frame.seq ?? 0;
    const inOrder = seq === lastSeq + 1;
    lastSeq = seq;
    if (inOrder) {
      stream.onEvent(frame);
    } else {
      logger.info({ op: stream.open, seq }, 'numbered stream lost a frame');
      stream.onStale();
    }
  };

  // What stops listening — both are set below, before any frame or status can need them.
  const stops: (() => void)[] = [];
  const release = (): void => {
    for (const stop of stops.splice(0)) {
      stop();
    }
  };

  // While ending, the only frame that matters is the answer — and it ends the stream at once.
  const ended = (frame: Envelope): void => {
    if (frame.correlationId === asked && frame.kind === 'error') {
      // Refused while ending: nothing was opened, nothing to close.
      release();
      return;
    }
    const given = frame.correlationId === asked ? stream.acknowledgement(frame) : null;
    if (given !== null) {
      close(given);
      release();
    }
  };

  stops.push(
    transport.observe((frame) => {
      if (ending) {
        ended(frame);
      } else if (!acknowledged(frame)) {
        event(frame);
      }
    }),
  );

  stops.push(
    transport.onStatus((status) => {
      if (status !== 'ready') {
        // The server forgets the streams of a connection that ended: nothing is left to close.
        id = null;
        asked = null;
        refused = false;
        if (ending) {
          release();
        }
      } else if (!ending && !refused && asked === null && id === null) {
        ask();
      }
    }),
  );

  return () => {
    if (asked !== null) {
      // Asked, not answered: an answer still on its way would leave the stream open on the server.
      ending = true;
      return;
    }
    if (id !== null) {
      close(id);
    }
    release();
  };
}
