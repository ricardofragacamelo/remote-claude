import { useMemo, useRef } from 'react';

import { useFollowTail } from '@/features/session';
import type { ScrollKeeper, TailControl } from '@/features/session';

/** The scroller of an assistant's conversation, what it holds, and whether its end is followed. */
export interface TranscriptFollow {
  readonly scroller: React.RefObject<HTMLDivElement | null>;
  readonly content: React.RefObject<HTMLDivElement | null>;
  readonly tail: TailControl;
}

type Memory = Parameters<ScrollKeeper['write']>[0];

/**
 * Keeps the end of the assistant's conversation [key] in view as its work arrives — while the person
 * is there: scrolled up to read, nothing pulls them down, and coming back follows again. Where it was
 * left lives as long as the conversation is on screen.
 */
export function useTranscriptFollow(key: string): TranscriptFollow {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const memories = useRef(new Map<string, Memory>());
  const keeper = useMemo<ScrollKeeper>(
    () => ({
      key,
      read: () => memories.current.get(key),
      write: (next) => {
        memories.current.set(key, next);
      },
    }),
    [key],
  );
  const tail = useFollowTail(scroller, content, keeper);
  return { scroller, content, tail };
}
