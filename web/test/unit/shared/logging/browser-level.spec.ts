import { describe, expect, it, vi } from 'vitest';

import {
  BROWSER_DEBUG_KEY,
  BROWSER_DEBUG_MS,
  createBrowserLevel,
} from '@/shared/logging/browser-level';
import type { BrowserLevelDeps, TabStorage } from '@/shared/logging/browser-level';

/** A tab's storage a test reads — or one that refuses everything. */
function memory(
  initial: Record<string, string> = {},
): TabStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

function refusing(): TabStorage {
  const no = (): never => {
    throw new Error('blocked');
  };
  return { getItem: no, setItem: no, removeItem: no };
}

/** The deps of a level, with a clock and a timer the test moves. */
function deps(storage: TabStorage, now = 1_000) {
  const timers: { run: () => void; at: number; cancelled: boolean }[] = [];
  const target = { level: 'info' };
  const clock = { now };
  const made: BrowserLevelDeps = {
    target,
    storage: () => storage,
    now: () => clock.now,
    schedule: (run, delayMs) => {
      const timer = { run, at: clock.now + delayMs, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  };
  const elapse = (ms: number): void => {
    clock.now += ms;
    for (const timer of timers) {
      if (!timer.cancelled && timer.at <= clock.now) {
        timer.cancelled = true;
        timer.run();
      }
    }
  };
  return { made, target, elapse };
}

describe('debug in this browser — plan 18, B-21, D-12, S-75', () => {
  it('raises this tab’s logger for thirty minutes, kept in the tab, and goes back by itself', () => {
    const storage = memory();
    const { made, target, elapse } = deps(storage);
    const level = createBrowserLevel(made);

    level.getState().enable();
    expect(target.level).toBe('debug');
    expect(level.getState().until).toBe(1_000 + BROWSER_DEBUG_MS);
    expect(storage.data[BROWSER_DEBUG_KEY]).toBe(String(1_000 + BROWSER_DEBUG_MS));

    elapse(BROWSER_DEBUG_MS);
    expect(target.level).toBe('info');
    expect(level.getState().until).toBeNull();
    expect(storage.data[BROWSER_DEBUG_KEY]).toBeUndefined();
  });

  it('goes back at once when switched off, and switching it on again moves the deadline', () => {
    const { made, target, elapse } = deps(memory());
    const level = createBrowserLevel(made);

    level.getState().enable();
    elapse(60_000);
    level.getState().enable();
    elapse(BROWSER_DEBUG_MS - 1);
    expect(target.level).toBe('debug');

    level.getState().disable();
    expect(target.level).toBe('info');
  });

  it('keeps what a reload of the tab finds still ahead — and forgets what passed', () => {
    const ahead = deps(memory({ [BROWSER_DEBUG_KEY]: String(1_000 + 5_000) }));
    const kept = createBrowserLevel(ahead.made);
    expect(kept.getState().until).toBe(6_000);
    expect(ahead.target.level).toBe('debug');
    ahead.elapse(5_000);
    expect(ahead.target.level).toBe('info');

    const past = deps(memory({ [BROWSER_DEBUG_KEY]: '500' }));
    expect(createBrowserLevel(past.made).getState().until).toBeNull();

    const garbage = deps(memory({ [BROWSER_DEBUG_KEY]: 'soon' }));
    expect(createBrowserLevel(garbage.made).getState().until).toBeNull();
  });

  it('works for the session alone when the tab’s storage refuses', () => {
    const { made, target } = deps(refusing());
    const level = createBrowserLevel(made);

    expect(level.getState().until).toBeNull();
    level.getState().enable();
    expect(target.level).toBe('debug');
    level.getState().disable();
    expect(target.level).toBe('info');
  });

  it('is the real tab’s by default', async () => {
    vi.resetModules();
    const { useBrowserLevel } = await import('@/shared/logging/browser-level');

    useBrowserLevel.getState().enable();
    expect(sessionStorage.getItem(BROWSER_DEBUG_KEY)).not.toBeNull();
    useBrowserLevel.getState().disable();
    expect(sessionStorage.getItem(BROWSER_DEBUG_KEY)).toBeNull();
  });
});
