import { useEffect, useRef, useState } from 'react';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import type { Ask } from '../lib/quick-asks';
import { isAnswering } from './useBuilderConversation';

/** The requests written while the assistant works, and the way to send or keep one. */
export interface QueuedAsks {
  /** Waiting, in the order written: each goes once the answer in course ends. */
  readonly queued: readonly Ask[];
  /** Sends [ask] now — or queues it, while the assistant answers. */
  submit(ask: Ask): void;
  remove(index: number): void;
}

/**
 * A request written while the assistant answers waits here and goes, one at a time, when that answer
 * ends — the backend takes one request at a time (S-54), and the person never has to wait to write.
 * A request that fails to go stops the queue: what is left waits for the next one sent by hand.
 */
export function useQueuedAsks(
  conversation: WorkflowBuilderConversation,
  sending: boolean,
  failed: boolean,
  send: (ask: Ask) => void,
): QueuedAsks {
  const [queued, setQueued] = useState<readonly Ask[]>([]);
  // Set when this hook sent one, until the answer is seen under way — so the next waits for it.
  const inFlight = useRef(false);
  const busy = isAnswering(conversation) || sending;
  const ended = conversation.state === 'ended';
  useEffect(() => {
    if (busy) {
      inFlight.current = false;
      return;
    }
    if (failed) {
      inFlight.current = false;
    }
    const [first, ...rest] = queued;
    if (ended || failed || inFlight.current || first === undefined) {
      return;
    }
    inFlight.current = true;
    setQueued(rest);
    send(first);
  }, [busy, ended, failed, queued, send]);
  return {
    queued: ended ? [] : queued,
    submit: (ask) => {
      // Behind the ones waiting — unless the queue stopped on a failure: then this one goes now.
      if (busy || (queued.length > 0 && !failed)) {
        setQueued((before) => [...before, ask]);
      } else {
        send(ask);
      }
    },
    remove: (index) => {
      setQueued((before) => before.filter((_each, at) => at !== index));
    },
  };
}
