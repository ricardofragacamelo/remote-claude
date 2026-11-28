import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useTimelineSplit } from '@/features/file-history/hooks/useTimeline';
import {
  DEFAULT_TIMELINE_LAYOUT,
  forgetTimeline,
  timelineStore,
} from '@/features/file-history/store/timeline.store';

const APP = '/srv/app';

afterEach(() => {
  forgetTimeline(null);
});

describe('the split of the Timeline with the tree above it', () => {
  it('starts closed, at the default split', () => {
    const { result } = renderHook(() => useTimelineSplit(APP));

    expect(result.current.open).toBe(false);
    expect(result.current.layout).toEqual(DEFAULT_TIMELINE_LAYOUT);
  });

  it('follows the section opening and closing', () => {
    const { result } = renderHook(() => useTimelineSplit(APP));

    act(() => {
      timelineStore(APP).getState().setOpen(true);
    });
    expect(result.current.open).toBe(true);

    act(() => {
      timelineStore(APP).getState().setOpen(false);
    });
    expect(result.current.open).toBe(false);
  });

  it('keeps the split a person dragged to', () => {
    const { result } = renderHook(() => useTimelineSplit(APP));

    act(() => {
      result.current.layoutChanged({ above: 25, timeline: 75 }, { isUserInteraction: true });
    });

    expect(result.current.layout).toEqual({ above: 25, timeline: 75 });
  });

  it('never keeps a split the panels settled on by themselves — a mount is not a choice', () => {
    const { result } = renderHook(() => useTimelineSplit(APP));

    act(() => {
      result.current.layoutChanged({ above: 0, timeline: 100 }, { isUserInteraction: false });
    });

    expect(result.current.layout).toEqual(DEFAULT_TIMELINE_LAYOUT);
  });

  it('keeps the split of its own folder tab only', () => {
    const { result } = renderHook(() => useTimelineSplit(APP));

    act(() => {
      result.current.layoutChanged({ above: 40, timeline: 60 }, { isUserInteraction: true });
    });

    expect(timelineStore('/srv/other').getState().layout).toEqual(DEFAULT_TIMELINE_LAYOUT);
  });

  it('keeps the same callback while the folder is the same, and a new one for another folder', () => {
    const { result, rerender } = renderHook(({ folder }) => useTimelineSplit(folder), {
      initialProps: { folder: APP },
    });
    const first = result.current.layoutChanged;

    rerender({ folder: APP });
    expect(result.current.layoutChanged).toBe(first);

    rerender({ folder: '/srv/other' });
    expect(result.current.layoutChanged).not.toBe(first);
  });
});
