/**
 * How often the devices are read again on their own (plan 17, D-11): every ten seconds while the
 * screen is on and the browser tab is visible, every minute for the pending badge everywhere else —
 * and never while the tab is hidden. Polling, not a WebSocket event: the WS envelope is per session.
 */
export const LIST_POLL_MS = 10_000;

export const BADGE_POLL_MS = 60_000;
