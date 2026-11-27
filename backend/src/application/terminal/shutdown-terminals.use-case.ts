import type { TerminalEnder } from './terminal-ender';
import type { TerminalRegistry } from './terminal-registry';

/** How long a terminal's shell has, on shutdown, to leave on its own `SIGHUP` before `SIGKILL`. */
export const SHUTDOWN_TERMINAL_KILL_AFTER_MS = 3_000;

/**
 * The two steps of the shutdown that belong to terminals — B-11, same split as
 * `ShutdownSessionsUseCase` and for the same reason: the socket closing sits **between** them
 * (docs/architecture/backend/06-realtime.md#shutdown). Every live terminal is told it is over
 * while the socket can still carry the news, then every socket closes with `1001`, and only then
 * does every PTY go.
 *
 * Unlike sessions, closing a PTY is synchronous (`node-pty`'s own `kill`, not an external process
 * whose stream we wait to end) — neither step needs to be awaited.
 */
export class ShutdownTerminalsUseCase {
  constructor(
    private readonly registry: TerminalRegistry,
    private readonly ender: TerminalEnder,
  ) {}

  /** Step 2: `terminal.exited { reason: 'shutdown' }` for every live terminal. */
  announce(): number {
    return this.registry.all().filter((live) => this.ender.announce(live, 'shutdown')).length;
  }

  /**
   * Step 4: `SIGHUP`/`SIGKILL` on **every** entry still in the registry, exited or not — one
   * already closed by its user moments earlier is not an error to end again (ADR-017, S-65).
   */
  release(): number {
    const entries = this.registry.all();

    for (const live of entries) {
      this.ender.release(live, SHUTDOWN_TERMINAL_KILL_AFTER_MS);
    }

    return entries.length;
  }
}
