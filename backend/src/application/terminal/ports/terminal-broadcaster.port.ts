import type { TerminalId } from '@domain/terminal';

/** One `terminal.*` event, as the wire names and shapes it — never a `sessionId` (D-07). */
export interface TerminalBroadcastEvent {
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * How a terminal's own events reach whichever connection currently watches it.
 *
 * A port rather than the transport itself, for the same reason as `SessionBroadcaster`: the hub,
 * `seq` and the single-viewer takeover are transport, and live in `infrastructure/websocket/`. A
 * terminal has **at most one** watcher at a time (D-07) — `publish` to nobody watching is simply
 * not delivered; the mirror still remembers it for whoever attaches next.
 */
export interface TerminalBroadcaster {
  publish(terminalId: TerminalId, event: TerminalBroadcastEvent): void;

  /** The `seq` an attach resumes from — the last one this terminal's stream has handed out. */
  currentSeq(terminalId: TerminalId): number;

  /**
   * Bytes queued on the one watcher's socket and not yet handed to the network — `0` with nobody
   * watching, same as a stand-in socket that never falls behind (D-05's flow control).
   */
  bufferedBytes(terminalId: TerminalId): number;

  /** The connection that sees the terminal now, or `null` when none does (D-07). */
  watcherOf(terminalId: TerminalId): string | null;

  /** `connectionId` stops watching `terminalId` — nothing changes when it was not the watcher. */
  release(terminalId: TerminalId, connectionId: string): void;
}

export const TERMINAL_BROADCASTER = Symbol('TerminalBroadcaster');
