import { useCallback, useEffect, useState } from 'react';

/**
 * Where the list was scrolled when an item opened as its own page, below `md` — what "back" returns
 * to (plan 14, S-97). In memory: it lives as long as the tab, which is as long as a "back" can.
 */
let remembered: { readonly key: string; readonly top: number } | null = null;

/** The element the screen scrolls in, above `element`. */
function scrollerOf(element: HTMLElement | null): HTMLElement | null {
  return element?.closest<HTMLElement>('[data-screen-scroll]') ?? null;
}

export interface ScrollMemory {
  /** The callback ref of the root of the list: where the scroller is looked for. */
  attach(element: HTMLDivElement | null): void;
  /** Keeps where the list is, before leaving it for an item's page. */
  remember(): void;
}

/**
 * Keeps the scroll of the list across a visit to an item's page, and gives it back once the same list
 * — the same search — has its rows again.
 *
 * @param key what makes it the same list: the search, written down
 * @param ready whether the rows are on screen
 */
export function useScrollMemory(key: string, ready: boolean): ScrollMemory {
  const [root, attach] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const scroller = scrollerOf(root);
    if (!ready || scroller === null || remembered?.key !== key) {
      return;
    }
    scroller.scrollTop = remembered.top;
    remembered = null;
  }, [key, ready, root]);

  const remember = useCallback(() => {
    remembered = { key, top: scrollerOf(root)?.scrollTop ?? 0 };
  }, [key, root]);

  return { attach, remember };
}
