import {
  isDiagLogsAppendedPayload,
  isDiagLogsFollowingPayload,
  isDiagLogsResetPayload,
} from '@remote-claude/contracts';
import type { Envelope } from '@remote-claude/contracts';

import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
import { wsClient } from '@/shared/api/ws';
import { logger } from '@/shared/logging/logger';
import { toAppError } from '@/shared/api/errors';
import type { AppError } from '@/shared/api/errors';
import type { LogBatch, LogFilter, LogResetReason } from '../types/logs';

/** What a screen needs from following the backend's log. */
export interface LogFollowSubscriber {
  /** The server follows it — again, after a reconnect. */
  onFollowing(): void;

  /** Lines that arrived, oldest first, and how many matching ones were never sent before them. */
  onBatch(batch: LogBatch): void;

  /**
   * The buffer started again (`restarted` — the follow goes on from its oldest line) or is switched
   * off (`disabled` — the follow has ended).
   */
  onReset(reason: LogResetReason): void;

  /** The socket went: nothing arrives until it is back, and then the follow is sent again. */
  onInterrupted(): void;

  /** `diag.logs.follow` was refused — `DIAG_LOG_FOLLOW_LIMIT`, `FORBIDDEN`, `INVALID_INPUT`. */
  onRefused(error: AppError): void;

  /** A frame was lost on the way — a hole in its `seq`: read the page again and follow anew. */
  onLost(): void;
}

/** Where one subscription stands. */
interface Follow {
  /** The cursor of the last line delivered — what the follow is sent again from. */
  after: string | null;

  /** The id of the `diag.logs.follow` waiting for its answer. */
  waiting: string | null;
  followId: string | null;
  lastSeq: number;

  /** Ended by the server, refused or lost — never sent again by a reconnect. */
  over: boolean;

  /** Let go by the screen — waiting, at most, for an answer to unfollow. */
  released: boolean;
}

/** The frame's `seq`, read against the subscription's: `'old'` was applied, `'hole'` lost one. */
function ordering(follow: Follow, frame: Envelope): 'next' | 'old' | 'hole' {
  const seq = frame.seq ?? 0;

  if (seq <= follow.lastSeq) {
    return 'old';
  }

  return seq === follow.lastSeq + 1 ? 'next' : 'hole';
}

/**
 * Follows the backend's log live over the socket (plan 18, B-19, D-04): `diag.logs.follow` from the
 * cursor the screen has — the `lastCursor` of the page it read, so there is no hole between the page
 * and the subscription —, the lots as they arrive, and the follow sent again from the last cursor it
 * delivered when the socket comes back. A `seq` that skips is a lost frame: the subscription is let go
 * and the screen told to read again, never handed a patch with a hole in it. A refusal is never
 * retried here — retrying a ceiling is hammering it (S-70).
 *
 * @returns the release — idempotent
 */
export function followLogs(
  filter: LogFilter,
  afterCursor: string | null,
  subscriber: LogFollowSubscriber,
  transport: SubscriptionTransport = wsClient,
): () => void {
  const follow: Follow = {
    after: afterCursor,
    waiting: null,
    followId: null,
    lastSeq: 0,
    over: false,
    released: false,
  };
  let detach = (): void => undefined;

  function send(): void {
    follow.followId = null;
    follow.lastSeq = 0;
    follow.waiting = transport.issue('diag.logs.follow', {
      filter,
      ...(follow.after === null ? {} : { afterCursor: follow.after }),
    });
    logger.debug({ op: 'diag.logs.follow', after: follow.after }, 'log follow requested');
  }

  /** Ends it here, telling the server when it still holds it. */
  function end(unfollow: boolean): void {
    if (unfollow && follow.followId !== null) {
      transport.command('diag.logs.unfollow', { followId: follow.followId });
    }

    follow.over = true;
    follow.followId = null;
    follow.waiting = null;
  }

  function answered(frame: Envelope): void {
    if (frame.correlationId !== follow.waiting || !isDiagLogsFollowingPayload(frame.payload)) {
      return;
    }

    follow.waiting = null;
    follow.followId = frame.payload.followId;

    if (follow.released) {
      end(true);
      detach();
      return;
    }

    logger.debug({ op: 'diag.logs.follow', followId: follow.followId }, 'log followed');
    subscriber.onFollowing();
  }

  /** Whether a frame of the stream is this subscription's next one — and a hole ends it. */
  function inOrder(frame: Envelope, followId: string): boolean {
    if (follow.followId === null || followId !== follow.followId) {
      return false;
    }

    const order = ordering(follow, frame);

    if (order === 'hole') {
      logger.warn(
        { op: 'diag.logs.follow', seq: frame.seq, last: follow.lastSeq },
        'log follow lost a frame',
      );
      end(true);
      subscriber.onLost();
    }

    follow.lastSeq = order === 'next' ? (frame.seq ?? 0) : follow.lastSeq;
    return order === 'next';
  }

  function appended(frame: Envelope): void {
    const payload = frame.payload;

    if (!isDiagLogsAppendedPayload(payload) || !inOrder(frame, payload.followId)) {
      return;
    }

    follow.after = payload.lastCursor;
    logger.debug(
      { op: 'diag.logs.follow', seq: frame.seq, lines: payload.entries.length, gap: payload.gap },
      'log lines received',
    );
    subscriber.onBatch({
      entries: payload.entries,
      lastCursor: payload.lastCursor,
      gap: payload.gap ?? 0,
    });
  }

  function reset(frame: Envelope): void {
    const payload = frame.payload;

    if (!isDiagLogsResetPayload(payload) || !inOrder(frame, payload.followId)) {
      return;
    }

    logger.info({ op: 'diag.logs.follow', reason: payload.reason }, 'log follow reset');

    // `restarted` goes on from the oldest line kept now; `disabled` is the last frame of it.
    if (payload.reason === 'disabled') {
      end(false);
    }

    subscriber.onReset(payload.reason);
  }

  function refused(frame: Envelope): void {
    if (frame.kind !== 'error' || frame.correlationId !== follow.waiting) {
      return;
    }

    end(false);

    if (follow.released) {
      detach();
      return;
    }

    const refusal = toAppError({ error: frame.payload }, frame.traceId ?? frame.id);
    logger.warn({ op: 'diag.logs.follow', code: refusal.code }, 'log follow refused');
    subscriber.onRefused(refusal);
  }

  const handlers: Readonly<Record<string, (frame: Envelope) => void>> = {
    'diag.logs.following': answered,
    'diag.logs.appended': appended,
    'diag.logs.reset': reset,
  };

  const stopFrames = transport.observe((frame) => {
    (handlers[frame.type] ?? refused)(frame);
  });

  function statusChanged(ready: boolean): void {
    if (ready && !follow.over && !follow.released && follow.waiting === null) {
      send();
      return;
    }

    if (ready) {
      return;
    }

    // A subscription dies with its socket, and the answer it waited for dies with it too.
    const wasLive = follow.followId !== null || follow.waiting !== null;
    follow.followId = null;
    follow.waiting = null;

    if (follow.released) {
      detach();
    } else if (wasLive && !follow.over) {
      subscriber.onInterrupted();
    }
  }

  let ready: boolean | null = null;
  const stopStatus = transport.onStatus((status) => {
    const now = status === 'ready';

    if (now !== ready) {
      ready = now;
      statusChanged(now);
    }
  });

  detach = () => {
    stopFrames();
    stopStatus();
  };

  return () => {
    if (follow.released) {
      return;
    }

    follow.released = true;
    logger.debug({ op: 'diag.logs.follow', followId: follow.followId }, 'log follow released');

    // An answer still on its way is unfollowed when it comes; anything else, now.
    if (follow.waiting === null) {
      end(true);
      detach();
    }
  };
}
