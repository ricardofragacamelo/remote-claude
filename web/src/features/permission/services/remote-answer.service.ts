import type { AppError } from '@/shared/api/errors';
import { sessionAttachments, wsClient } from '@/shared/api/ws';
import { logger } from '@/shared/logging/logger';
import { permissionQueueOf } from '../store/permission.store';
import type { PermissionQueueState } from '../store/permission.store';
import type { PermissionRequest } from '../types/permission';
import { intoQueue } from './permission-attachment';
import { answerRefusalOf, sendAnswer, sendExtension } from './permission.service';
import type { Answer } from './permission.service';

/** How long answering from afar waits for the session to say something back. */
export const REMOTE_WAIT_MS = 10_000;

/**
 * How answering a request of a session that is not on screen ended (plan 31, D-26):
 *
 * - `sent` — it went, and the session settled the request;
 * - `gone` — there was no request any more: answered elsewhere, refused by its deadline, its session
 *   ended — or it expired between the attach and the answer (S-104);
 * - `offline` — the socket was down, and nothing left;
 * - `refused` — the server refused the answer, with why.
 */
export type RemoteAnswerEnd =
  | { readonly kind: 'sent' }
  | { readonly kind: 'gone' }
  | { readonly kind: 'offline' }
  | { readonly kind: 'refused'; readonly error: AppError };

/** The request in the queue once the attach replayed it — or `null` when it never comes. */
function pendingIn(
  queue: { getState(): PermissionQueueState; subscribe(listener: () => void): () => void },
  requestId: string,
  waitMs: number,
): Promise<PermissionRequest | null> {
  const find = (): PermissionRequest | null | undefined => {
    const state = queue.getState();
    const pending = state.pending.find((request) => request.requestId === requestId);
    if (pending !== undefined) {
      return pending;
    }
    return state.settled.some((outcome) => outcome.requestId === requestId) ? null : undefined;
  };

  return new Promise((resolve) => {
    const now = find();
    if (now !== undefined) {
      resolve(now);
      return;
    }
    const timer = setTimeout(() => {
      stop();
      resolve(null);
    }, waitMs);
    const stop = queue.subscribe(() => {
      const found = find();
      if (found !== undefined) {
        clearTimeout(timer);
        stop();
        resolve(found);
      }
    });
  });
}

/** Waits for the request to settle, or for the answer to be refused. */
function settled(
  queue: { getState(): PermissionQueueState; subscribe(listener: () => void): () => void },
  requestId: string,
  answerId: string,
  waitMs: number,
): Promise<RemoteAnswerEnd> {
  return new Promise((resolve) => {
    const done = (end: RemoteAnswerEnd): void => {
      clearTimeout(timer);
      stopQueue();
      stopFrames();
      resolve(end);
    };
    const isSettled = (): boolean =>
      queue.getState().settled.some((outcome) => outcome.requestId === requestId);
    const timer = setTimeout(() => {
      done({ kind: 'sent' });
    }, waitMs);
    const stopQueue = queue.subscribe(() => {
      if (isSettled()) {
        done({ kind: 'sent' });
      }
    });
    const stopFrames = wsClient.observe((frame) => {
      const refusal = answerRefusalOf(frame, answerId);
      if (refusal !== null) {
        done(
          refusal.code === 'PERMISSION_REQUEST_EXPIRED' ||
            refusal.code === 'PERMISSION_REQUEST_NOT_FOUND'
            ? { kind: 'gone' }
            : { kind: 'refused', error: refusal },
        );
      }
    });
  });
}

/**
 * Answers a request of a session from somewhere that does not show it — the decision box (plan 31,
 * D-26). The session is attached **only for this**: long enough for the attach to replay the request
 * (the answer is a response to that frame) and for the session to settle it, and let go after, however
 * it ended. A box that stayed attached would silence the push of every new request of that session.
 * `afterSent` runs the moment the answer left, still attached.
 */
export async function answerFromAfar(
  sessionId: string,
  requestId: string,
  answer: Omit<Answer, 'requestId' | 'frameId'>,
  waitMs: number = REMOTE_WAIT_MS,
  afterSent?: () => void,
): Promise<RemoteAnswerEnd> {
  const queue = permissionQueueOf(sessionId);
  const release = sessionAttachments.retain('permission', sessionId, () => intoQueue(sessionId));
  logger.debug({ op: 'permission.remoteAnswer', sessionId, requestId }, 'attached to answer');

  try {
    const request = await pendingIn(queue, requestId, waitMs);
    if (request === null) {
      return { kind: 'gone' };
    }
    const left = sendAnswer(wsClient, { ...answer, requestId, frameId: request.frameId });
    if (left === null) {
      return { kind: 'offline' };
    }
    // Right behind the answer, as the session's own screen does: what follows it (the mode a plan
    // goes on in) reaches the server before the agent's next request does.
    afterSent?.();

    return await settled(queue, requestId, left, waitMs);
  } finally {
    release();
    logger.debug(
      { op: 'permission.remoteAnswer', sessionId, requestId },
      'detached after answering',
    );
  }
}

/** Asks more time for a request of a session not on screen — attached just as long (D-26). */
export async function extendFromAfar(
  sessionId: string,
  requestId: string,
  waitMs: number = REMOTE_WAIT_MS,
): Promise<boolean> {
  const queue = permissionQueueOf(sessionId);
  const release = sessionAttachments.retain('permission', sessionId, () => intoQueue(sessionId));

  try {
    const request = await pendingIn(queue, requestId, waitMs);
    return request !== null && sendExtension(wsClient, requestId);
  } finally {
    release();
  }
}
