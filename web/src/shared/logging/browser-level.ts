import { create } from 'zustand';
import type { StoreApi, UseBoundStore } from 'zustand';

import { logger } from './logger';

/** How long "debug in this browser" lasts once switched on (plan 18, D-12). */
export const BROWSER_DEBUG_MS = 30 * 60_000;

/**
 * Where the deadline is kept: the **tab's** storage, never `localStorage` — closing the tab ends it,
 * and another tab of the same browser is not affected (D-12).
 */
export const BROWSER_DEBUG_KEY = 'rc.tab.browserDebugUntil';

/** The part of a `Storage` this module uses. */
export type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** What the level of this browser's logger depends on — real ones by default, fakes in a test. */
export interface BrowserLevelDeps {
  /** The logger whose level changes; its level at creation is the build's. */
  readonly target: { level: string };
  storage(): TabStorage;
  now(): number;
  schedule(run: () => void, delayMs: number): () => void;
}

export interface BrowserLevelState {
  /** When `debug` goes back to the build's level, in epoch milliseconds — `null` while it is off. */
  readonly until: number | null;

  /** `debug` in this tab for {@link BROWSER_DEBUG_MS}, from now — again, the deadline moves. */
  enable(): void;

  /** Back to the build's level, now. */
  disable(): void;
}

/** The deadline kept in the tab, when there is one still ahead — anything else is "off". */
function readDeadline(deps: BrowserLevelDeps): number | null {
  try {
    const raw = deps.storage().getItem(BROWSER_DEBUG_KEY);
    const until = raw === null ? Number.NaN : Number(raw);

    return Number.isFinite(until) && until > deps.now() ? until : null;
  } catch (error) {
    logger.debug(
      { op: 'storage.read', key: BROWSER_DEBUG_KEY, err: String(error) },
      'tab storage unreadable — browser debug off',
    );
    return null;
  }
}

/** Keeps (or forgets) the deadline in the tab; a storage that refuses only loses the reload. */
function writeDeadline(deps: BrowserLevelDeps, until: number | null): void {
  try {
    if (until === null) {
      deps.storage().removeItem(BROWSER_DEBUG_KEY);
    } else {
      deps.storage().setItem(BROWSER_DEBUG_KEY, String(until));
    }
  } catch (error) {
    logger.debug(
      { op: 'storage.write', key: BROWSER_DEBUG_KEY, err: String(error) },
      'tab storage refused — browser debug lasts until a reload',
    );
  }
}

/**
 * The level of this browser's logger, in execution (plan 18, B-21, D-12): "debug in this browser"
 * for thirty minutes, kept in the tab, back to the build's level when the time is up, when it is
 * switched off, or when the tab closes. The lines go to this browser's console and never leave it —
 * which is why anybody may switch it on, operator or not (docs/architecture/web/05-logging.md).
 */
export function createBrowserLevel(
  deps: BrowserLevelDeps,
): UseBoundStore<StoreApi<BrowserLevelState>> {
  const built = deps.target.level;
  let cancel: (() => void) | null = null;

  const store = create<BrowserLevelState>(() => ({
    until: null,
    enable: () => {
      apply(deps.now() + BROWSER_DEBUG_MS);
      logger.info({ op: 'logging.browserLevel', level: 'debug' }, 'browser debug on');
    },
    disable: () => {
      apply(null);
      logger.info({ op: 'logging.browserLevel', level: built }, 'browser debug off');
    },
  }));

  function apply(until: number | null): void {
    cancel?.();
    cancel = null;
    deps.target.level = until === null ? built : 'debug';
    writeDeadline(deps, until);
    store.setState({ until });

    if (until !== null) {
      cancel = deps.schedule(() => {
        store.getState().disable();
      }, until - deps.now());
    }
  }

  // A reload of the same tab keeps what was switched on, for the time that is left.
  const kept = readDeadline(deps);

  if (kept !== null) {
    apply(kept);
  }

  return store;
}

/** The level of this tab's logger. */
export const useBrowserLevel = createBrowserLevel({
  target: logger,
  storage: () => globalThis.sessionStorage,
  now: () => Date.now(),
  schedule: (run, delayMs) => {
    const timer = setTimeout(run, delayMs);
    return () => {
      clearTimeout(timer);
    };
  },
});
