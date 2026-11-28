import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useLogTail } from '@/features/diagnostics/hooks/useLogTail';
import type { TailTarget } from '@/features/diagnostics/hooks/useLogTail';
import * as follow from '@/features/diagnostics/services/log-follow.service';
import type { LogFollowSubscriber } from '@/features/diagnostics/services/log-follow.service';
import { aFailure, anEntry } from '../../../../support/logs';

/** Each subscription the hook made, with what it was given and whether it was released. */
interface Made {
  readonly after: string | null;
  readonly subscriber: LogFollowSubscriber;
  released: boolean;
}

let made: Made[] = [];

function target(overrides: Partial<TailTarget> = {}): TailTarget {
  return {
    filter: {},
    viewKey: 'v',
    generation: 1,
    ready: true,
    lastCursor: 'e7.1',
    append: vi.fn(),
    reset: vi.fn(),
    reload: vi.fn(),
    ...overrides,
  };
}

function pageIs(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function last(): Made {
  const subscription = made.at(-1);
  if (subscription === undefined) throw new Error('no subscription');
  return subscription;
}

describe('useLogTail — plan 18, B-19', () => {
  beforeEach(() => {
    made = [];
    vi.spyOn(follow, 'followLogs').mockImplementation((_filter, after, subscriber) => {
      const subscription: Made = { after, subscriber, released: false };
      made.push(subscription);
      return () => {
        subscription.released = true;
      };
    });
  });

  afterEach(() => {
    pageIs('visible');
    vi.restoreAllMocks();
  });

  it('follows only while asked to and the view is ready, from its last cursor', () => {
    const { result, rerender } = renderHook(
      ({ on, view }: { on: boolean; view: TailTarget }) => useLogTail(on, view),
      { initialProps: { on: false, view: target({ ready: false }) } },
    );
    expect(result.current.status).toBe('off');

    rerender({ on: true, view: target({ ready: false }) });
    expect(made).toHaveLength(0);
    expect(result.current.status).toBe('off');

    rerender({ on: true, view: target() });
    expect(made).toHaveLength(1);
    expect(last().after).toBe('e7.1');
    expect(result.current.status).toBe('starting');

    act(() => {
      last().subscriber.onFollowing();
    });
    expect(result.current.status).toBe('live');
  });

  it('hands lots and resets to the view, and a lost frame to a reload', () => {
    const view = target();
    renderHook(() => useLogTail(true, view));

    act(() => {
      last().subscriber.onBatch({ entries: [anEntry(2)], lastCursor: 'e7.2', gap: 0 });
      last().subscriber.onReset('restarted');
      last().subscriber.onLost();
    });

    expect(view.append).toHaveBeenCalledTimes(1);
    expect(view.reset).toHaveBeenCalledWith('restarted');
    expect(view.reload).toHaveBeenCalledTimes(1);
  });

  it('lets go when the tab is hidden, and follows again from the last cursor on return — S-67', () => {
    let view = target({ lastCursor: 'e7.1' });
    const { result, rerender } = renderHook(() => useLogTail(true, view));
    act(() => {
      last().subscriber.onFollowing();
    });

    pageIs('hidden');
    expect(made[0]?.released).toBe(true);
    expect(result.current.status).toBe('off');

    view = target({ lastCursor: 'e7.40' });
    rerender();
    pageIs('visible');

    expect(made).toHaveLength(2);
    expect(last().after).toBe('e7.40');
    expect(result.current.status).toBe('starting');
  });

  it('switched off and on twice, subscribes once each time and releases each — S-71', () => {
    const { rerender } = renderHook(({ on }: { on: boolean }) => useLogTail(on, target()), {
      initialProps: { on: true },
    });

    rerender({ on: false });
    rerender({ on: true });
    rerender({ on: false });
    rerender({ on: true });

    expect(made).toHaveLength(3);
    expect(made.slice(0, 2).every((each) => each.released)).toBe(true);
  });

  it('says a refusal, does not try again by itself, and tries on "try again" — S-70', () => {
    const { result } = renderHook(() => useLogTail(true, target()));
    const limit = aFailure('DIAG_LOG_FOLLOW_LIMIT', 'diagnostics.error.followLimit', { limit: 2 });

    act(() => {
      last().subscriber.onRefused(limit);
    });
    expect(result.current).toMatchObject({ status: 'refused', error: limit });
    expect(made).toHaveLength(1);

    act(() => {
      result.current.retry();
    });
    expect(made).toHaveLength(2);
    expect(result.current.status).toBe('starting');
  });

  it('says the socket dropped, and that following ended with the buffer off', () => {
    const { result } = renderHook(() => useLogTail(true, target()));

    act(() => {
      last().subscriber.onInterrupted();
    });
    expect(result.current.status).toBe('interrupted');

    act(() => {
      last().subscriber.onReset('disabled');
    });
    expect(result.current.status).toBe('ended');
    expect(made[0]?.released).toBe(true);
  });

  it('follows anew for a new view or a new first page', () => {
    const { rerender } = renderHook(({ view }: { view: TailTarget }) => useLogTail(true, view), {
      initialProps: { view: target() },
    });

    rerender({ view: target({ generation: 2 }) });
    rerender({ view: target({ generation: 2, viewKey: 'w' }) });

    expect(made).toHaveLength(3);
  });
});
