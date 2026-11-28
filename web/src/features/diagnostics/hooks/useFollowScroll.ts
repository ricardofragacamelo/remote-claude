import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject, UIEvent } from 'react';

/** What the list does with its scroll while lines arrive. */
export interface FollowScroll {
  /** The list sits at its end: new lines scroll it along. */
  readonly pinned: boolean;

  /** Lines that arrived since the person scrolled up — "N new lines". */
  readonly unseen: number;
  onScroll(event: UIEvent<HTMLElement>): void;

  /** Back to the end, and along with the new lines again. */
  toEnd(): void;
}

/** How close to the end still counts as "at the end", in pixels — a row's worth of slack. */
const SLACK = 24;

function atEnd(element: HTMLElement): boolean {
  return element.scrollTop + element.clientHeight >= element.scrollHeight - SLACK;
}

/** Moves the list — the one write this hook makes to the page. */
function scrollTo(element: HTMLElement, top: number): void {
  element.scrollTop = top;
}

/**
 * The scroll of the live list (plan 18, B-19, S-66): new lines come in at the end and the list goes
 * along with them — until the person scrolls up to read, which pauses it and counts what arrives;
 * "N new lines" takes it back to the end. Lines read in **before** the first (the older ones) keep
 * the row on screen where it was.
 *
 * @param rows the keys of the rows, in order — what tells an append from a prepend
 * @param received how many lines the follow ever brought (`LogView.received`)
 */
export function useFollowScroll(
  scroller: RefObject<HTMLElement | null>,
  rows: readonly string[],
  received: number,
  rowHeight: number,
): FollowScroll {
  const [pinned, setPinned] = useState(true);
  const [pausedAt, setPausedAt] = useState(received);
  const first = useRef<string | undefined>(rows[0]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const was = first.current;
    first.current = rows[0];

    if (element === null) {
      return;
    }

    if (pinned) {
      scrollTo(element, element.scrollHeight);
      return;
    }

    // Older lines landed above: the row that was first is further down now, and so is the view.
    const moved = was === undefined || was === rows[0] ? -1 : rows.indexOf(was);
    if (moved > 0) {
      scrollTo(element, element.scrollTop + moved * rowHeight);
    }
  }, [scroller, rows, pinned, rowHeight]);

  const onScroll = useCallback(
    (event: UIEvent<HTMLElement>) => {
      const end = atEnd(event.currentTarget);

      if (end !== pinned) {
        setPinned(end);
        setPausedAt(received);
      }
    },
    [pinned, received],
  );

  const toEnd = (): void => {
    const element = scroller.current;

    if (element !== null) {
      scrollTo(element, element.scrollHeight);
    }

    setPinned(true);
  };

  return { pinned, unseen: pinned ? 0 : Math.max(0, received - pausedAt), onScroll, toEnd };
}
