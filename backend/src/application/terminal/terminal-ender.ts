import type { TerminalExitReason } from '@domain/terminal';
import type { TerminalBroadcaster } from './ports/terminal-broadcaster.port';
import type { LiveTerminal } from './terminal-registry';

/** How long an ended terminal's shell has to leave on its own `SIGHUP` before `SIGKILL` (ADR-017). */
export const END_TERMINAL_KILL_AFTER_MS = 3_000;

/**
 * The one way a live terminal is ended by us, not by its own process exiting: announced, released.
 *
 * Four callers end a terminal this way — the detach-grace sweep, the idle-TTL sweep, an allowlist
 * reload revoking its owner, and the shutdown — and each of them has to announce why and then
 * release the PTY, or one of them eventually leaves a shell behind. Written once (plan 12, B-11).
 *
 * Unlike `SessionEnder`, {@link release} never removes the entry from the registry: a terminal
 * stays there, exited, until `ReapTerminalsUseCase` collects it — `terminal.close` sent twice has
 * to answer `command.accepted` both times (S-75), which needs the entry still findable for at
 * least one more sweep.
 */
export class TerminalEnder {
  constructor(private readonly broadcaster: TerminalBroadcaster) {}

  /**
   * Marks the terminal over and tells whoever watches it why.
   *
   * @returns `false` when it was already over — somebody else ended it first, and announcing it
   *   again would double the `terminal.exited` a watcher sees
   */
  announce(live: LiveTerminal, reason: TerminalExitReason): boolean {
    if (live.terminal.isExited) {
      return false;
    }

    // Closed **before** the PTY goes: the real exit arrives later, through `onExit`, and finds the
    // terminal already exited — the first reason sticks (`Terminal.exitWith`), and `OpenTerminalUseCase`
    // skips its own broadcast when that happens, so only this one ever reaches the wire.
    live.terminal.exitWith({ code: null, signal: null, reason });
    this.broadcaster.publish(live.terminal.id, {
      type: 'terminal.exited',
      payload: { terminalId: live.terminal.id.value, code: null, reason },
    });

    return true;
  }

  /** Ends the PTY and disposes the headless mirror — never the registry entry (see above). */
  release(live: LiveTerminal, killAfterMs: number): void {
    live.handle.close(killAfterMs);
    live.mirror.dispose();
  }

  /** Both halves, for one terminal. Ending one that is already over only releases what is left. */
  end(live: LiveTerminal, reason: TerminalExitReason, killAfterMs: number): boolean {
    const announced = this.announce(live, reason);
    this.release(live, killAfterMs);
    return announced;
  }
}
