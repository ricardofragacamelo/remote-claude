import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { AppError } from '@/shared/api/errors';
import { usePageVisible } from '@/shared/hooks/usePageVisible';
import { followLogs } from '../services/log-follow.service';
import type { LogBatch, LogFilter, LogResetReason } from '../types/logs';

/**
 * Where following stands, as the bar of the list says it: `off` (not asked, or the tab is hidden),
 * `starting`, `live`, `interrupted` (the socket went; it comes back by itself), `refused` (a ceiling
 * — never retried on its own), `ended` (the buffer was switched off).
 */
export type TailStatus = 'off' | 'starting' | 'live' | 'interrupted' | 'refused' | 'ended';

/** What following needs from the view it feeds. */
export interface TailTarget {
  readonly filter: LogFilter;

  /** The view's key — a new one is a new subscription. */
  readonly viewKey: string;

  /** Bumped by each first page — a new subscription, from that page's last cursor. */
  readonly generation: number;

  /** The view is on screen and has its first page. */
  readonly ready: boolean;

  /** The newest cursor the view has — read when a subscription begins, never a reason to begin. */
  readonly lastCursor: string | null;
  append(batch: LogBatch): void;
  reset(reason: LogResetReason): void;

  /** A frame was lost: the page is read again, and a new subscription follows it. */
  reload(): void;
}

/** What the last subscription said, and which subscription said it. */
interface TailState {
  readonly token: string;
  readonly status: TailStatus;
  readonly error: AppError | null;
}

export interface LogTail {
  readonly status: TailStatus;

  /** Why it was refused — `DIAG_LOG_FOLLOW_LIMIT` with its ceiling, above all. */
  readonly error: AppError | null;

  /** Try again after a refusal. */
  retry(): void;
}

/**
 * Follows the backend's log live while the person asked for it and looks at it (plan 18, B-19): from
 * the view's last cursor, into the same view. A hidden tab lets go of the subscription, and coming
 * back follows again from the last cursor the view has (S-67) — the rule of a suspended resource of
 * the folder tabs of plan 06. The socket that comes back follows again by itself (S-70); a refusal
 * is said, and waits for "try again". Switching it off and on never draws a line twice (S-71): the
 * view keeps each line once.
 */
export function useLogTail(following: boolean, target: TailTarget): LogTail {
  const visible = usePageVisible();
  const on = following && visible;
  const [round, setRound] = useState({ on, value: 0 });
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<TailState>({ token: '', status: 'off', error: null });
  const latest = useRef(target);

  // Each time it is switched on — or the tab comes back — is a round of its own: a refusal or an
  // end of the round before is not this one's.
  if (round.on !== on) {
    setRound({ on, value: on ? round.value + 1 : round.value });
  }

  useLayoutEffect(() => {
    latest.current = target;
  });

  const token = `${String(round.value)}|${String(attempt)}|${target.viewKey}|${String(target.generation)}`;
  const mine = state.token === token ? state : null;
  const wanted = on && target.ready && !stopped(mine);

  useEffect(() => {
    if (!wanted) {
      return undefined;
    }

    const settle = (status: TailStatus, error: AppError | null = null): void => {
      setState({ token, status, error });
    };

    return followLogs(latest.current.filter, latest.current.lastCursor, {
      onFollowing: () => {
        settle('live');
      },
      onBatch: (batch) => {
        latest.current.append(batch);
      },
      onReset: (reason) => {
        latest.current.reset(reason);
        if (reason === 'disabled') {
          settle('ended');
        }
      },
      onInterrupted: () => {
        settle('interrupted');
      },
      onRefused: (refusal) => {
        settle('refused', refusal);
      },
      onLost: () => {
        latest.current.reload();
      },
    });
  }, [wanted, token]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { ...shown(on, target.ready, mine), retry };
}

/** Whether this round's subscription ended for good: refused, or the buffer switched off. */
function stopped(mine: TailState | null): boolean {
  return mine !== null && (mine.error !== null || mine.status === 'ended');
}

/** What the bar says: nothing while off, else what this round's subscription last said. */
function shown(
  on: boolean,
  ready: boolean,
  mine: TailState | null,
): Pick<LogTail, 'status' | 'error'> {
  if (!on || mine === null) {
    return { status: on && ready ? 'starting' : 'off', error: null };
  }

  return { status: mine.status, error: mine.error };
}
