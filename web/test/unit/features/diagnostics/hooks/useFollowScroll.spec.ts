import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { UIEvent } from 'react';

import { useFollowScroll } from '@/features/diagnostics/hooks/useFollowScroll';

/** A scroller with the sizes a test says — jsdom lays nothing out. */
function scroller(scrollHeight: number, clientHeight: number, scrollTop = 0): HTMLDivElement {
  const element = document.createElement('div');
  Object.defineProperty(element, 'scrollHeight', { configurable: true, get: () => scrollHeight });
  Object.defineProperty(element, 'clientHeight', { configurable: true, get: () => clientHeight });
  element.scrollTop = scrollTop;
  return element;
}

function scrolled(element: HTMLElement): UIEvent<HTMLElement> {
  return { currentTarget: element } as unknown as UIEvent<HTMLElement>;
}

describe('useFollowScroll — plan 18, B-19, S-66', () => {
  it('goes along with new lines while at the end', () => {
    const element = scroller(1000, 200);
    const ref = { current: element };
    const { rerender, result } = renderHook(
      ({ rows }: { rows: string[] }) => useFollowScroll(ref, rows, 0, 20),
      { initialProps: { rows: ['a'] } },
    );

    rerender({ rows: ['a', 'b'] });

    expect(element.scrollTop).toBe(1000);
    expect(result.current).toMatchObject({ pinned: true, unseen: 0 });
  });

  it('pauses when scrolled up, counts what arrives, and goes back to the end on request', () => {
    const element = scroller(1000, 200, 0);
    const ref = { current: element };
    const { rerender, result } = renderHook(
      ({ rows, received }: { rows: string[]; received: number }) =>
        useFollowScroll(ref, rows, received, 20),
      { initialProps: { rows: ['a'], received: 0 } },
    );

    element.scrollTop = 100;
    act(() => {
      result.current.onScroll(scrolled(element));
      result.current.onScroll(scrolled(element));
    });
    rerender({ rows: ['a', 'b', 'c'], received: 2 });

    expect(result.current).toMatchObject({ pinned: false, unseen: 2 });
    expect(element.scrollTop).toBe(100);

    act(() => {
      result.current.toEnd();
    });
    expect(result.current).toMatchObject({ pinned: true, unseen: 0 });
    expect(element.scrollTop).toBe(1000);
  });

  it('keeps the row on screen where it was when older lines land above it', () => {
    const element = scroller(1000, 200, 0);
    const ref = { current: element };
    const { rerender, result } = renderHook(
      ({ rows }: { rows: string[] }) => useFollowScroll(ref, rows, 0, 20),
      { initialProps: { rows: ['c', 'd'] } },
    );

    element.scrollTop = 40;
    act(() => {
      result.current.onScroll(scrolled(element));
    });
    rerender({ rows: ['a', 'b', 'c', 'd'] });

    expect(element.scrollTop).toBe(80);
  });

  it('does nothing without a scroller', () => {
    const { result, rerender } = renderHook(
      ({ rows }: { rows: string[] }) => useFollowScroll({ current: null }, rows, 0, 20),
      { initialProps: { rows: ['a'] } },
    );

    rerender({ rows: ['a', 'b'] });
    act(() => {
      result.current.toEnd();
    });

    expect(result.current.pinned).toBe(true);
  });
});
