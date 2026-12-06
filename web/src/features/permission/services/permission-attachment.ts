import type { SessionSubscriber } from '@/shared/api/ws-client';
import { permissionQueueOf } from '../store/permission.store';

/**
 * Everything a subscription of the questions of a session does, written against the queue of the
 * session and nothing else — what the screen of the session, the folder tab that keeps it attached
 * and the decision box (plan 31, D-26) all hand the transport.
 */
export function intoQueue(sessionId: string): SessionSubscriber {
  const queue = permissionQueueOf(sessionId);

  return {
    onEvent: (frame) => {
      queue.getState().apply(frame);
    },
    onGap: () => {
      queue.getState().reset();
    },
    // Always from the beginning of what the buffer has: a question is a `request` frame and
    // carries no `seq`, so this queue has no position of its own to resume from.
    lastSeq: () => 0,
  };
}
