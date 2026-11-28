import { useBrowserLevel } from '@/shared/logging/browser-level';

/** "Debug in this browser", as a control and an indicator read it. */
export interface BrowserDebug {
  /** When it goes back to the build's level — `null` while it is off. */
  readonly until: number | null;
  toggle(): void;
  disable(): void;
}

/**
 * "Debug in this browser" (plan 18, B-21, D-12, S-75): this tab's logger at `debug` for thirty
 * minutes, for anybody — the lines go to this browser's console and never leave it.
 */
export function useBrowserDebug(): BrowserDebug {
  const until = useBrowserLevel((state) => state.until);
  const enable = useBrowserLevel((state) => state.enable);
  const disable = useBrowserLevel((state) => state.disable);

  return {
    until,
    toggle: until === null ? enable : disable,
    disable,
  };
}
