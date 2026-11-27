/**
 * Who the terminal is open to (plan 12, D-08) — the `terminal:` section of the same allowlist
 * file `WorkspaceAllowlistSource` reads, read **live** on every use, never cached: a `SIGHUP`
 * reload that removes a user has to reach the very next `terminal.open` of theirs.
 *
 * `ReloadableWorkspaceAllowlist` already answers this shape (`allowsTerminal(userId: string)`,
 * B-02) — no adapter of its own, just this port naming what the use cases of B-09 need from it.
 */
export interface TerminalAllowlistSource {
  allowsTerminal(userId: string): boolean;

  /**
   * Whether the terminal is open to anybody at all, right now (D-04) — read once, at boot, to
   * decide whether `node-pty` is worth loading in the first place. A later reload that opens it to
   * someone when this was `false` at boot still needs the backend restarted: the native module's
   * one chance to load was boot itself.
   */
  anyTerminalUsers(): boolean;
}

export const TERMINAL_ALLOWLIST_SOURCE = Symbol('TerminalAllowlistSource');
