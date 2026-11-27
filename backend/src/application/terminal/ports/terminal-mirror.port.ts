/**
 * A headless copy of the screen a terminal draws, fed the same bytes as the PTY (plan 12, D-07,
 * F1 · B-10).
 *
 * What a reattach needs is not a replay of events, it is **what the screen looks like now** —
 * cursor, mode, the alternate screen `vim` left it in, and the last `RC_TERMINAL_SCROLLBACK_LINES`
 * of it. Nothing here is a business rule; it exists purely to answer that one question, which is
 * why it is a port the one adapter behind it (`@xterm/headless`) may answer however it wants.
 */
export interface TerminalMirror {
  /**
   * Feeds the mirror the same bytes the PTY produced, in order.
   *
   * Fire-and-forget on purpose — an `onData` callback has nowhere to send a rejection, and
   * nothing here can fail short of a bug. Parsing is asynchronous underneath (`@xterm/headless`'s
   * own contract); {@link snapshot} is what actually waits for it.
   */
  write(data: string): void;

  /** The screen changed shape — same `cols`/`rows` the PTY itself was resized to. */
  resize(cols: number, rows: number): void;

  /**
   * The screen, serialized: what a reattach replays before the live stream continues.
   *
   * Waits for every `write` already called to finish parsing first — a snapshot taken the instant
   * after a burst of output must show that burst, not whatever had been parsed by then.
   */
  snapshot(): Promise<string>;

  /** Releases whatever the mirror held. Never called twice; the registry owns the one call. */
  dispose(): void;
}

/** Makes the one mirror a terminal has, for its whole life. */
export interface TerminalMirrorPort {
  create(cols: number, rows: number): TerminalMirror;
}

export const TERMINAL_MIRROR_PORT = Symbol('TerminalMirrorPort');
