import type { Clock } from '@domain/shared';
import type { TerminalId } from '@domain/terminal';
import { END_TERMINAL_KILL_AFTER_MS, TerminalEnder } from './terminal-ender';
import type { TerminalRegistry } from './terminal-registry';

/** One pass's outcome — the ids affected, for the caller to log and to forget on the hub's side. */
export interface ReapedTerminals {
  /** Ended for `viewerGone` — detached past `RC_TERMINAL_DETACH_GRACE_MS`. */
  readonly viewerGone: readonly TerminalId[];
  /** Ended for `idleTimeout` — no human input for `RC_TERMINAL_IDLE_TTL_MS`. */
  readonly idleTimeout: readonly TerminalId[];
  /** Already exited by any reason, and now removed from the registry (B-11). */
  readonly removed: readonly TerminalId[];
}

/**
 * One periodic pass of the terminal lifecycle sweep — B-11, the terminal twin of
 * `ReapIdleSessionsUseCase`.
 *
 * Three independent checks, in this order, per live terminal:
 *
 * 1. already `exited` (by any reason — a user's own `close`, a previous pass of this same sweep,
 *    or the process dying on its own) → removed from the registry. Not sooner: `terminal.close`
 *    sent twice has to answer `command.accepted` both times (S-75), which needs at least one more
 *    pass to still find the entry.
 * 2. `detached` past the grace period → ended with `viewerGone`.
 * 3. no human input past the idle TTL, whether watched or not → ended with `idleTimeout`.
 *
 * A terminal caught by (2) or (3) is not also removed this same pass — `TerminalEnder.announce`
 * marks it `exited` synchronously, but giving it one more pass before removal is what (1)'s own
 * comment is for.
 */
export class ReapTerminalsUseCase {
  constructor(
    private readonly registry: TerminalRegistry,
    private readonly ender: TerminalEnder,
    private readonly clock: Clock,
    /** The terminal's configuration in force — read on every pass (ADR-033). */
    private readonly terminal: { readonly detachGraceMs: number; readonly idleTtlMs: number },
  ) {}

  execute(): ReapedTerminals {
    const now = this.clock.now();
    const viewerGone: TerminalId[] = [];
    const idleTimeout: TerminalId[] = [];
    const removed: TerminalId[] = [];

    for (const live of this.registry.all()) {
      if (live.terminal.isExited) {
        this.registry.remove(live.terminal.id);
        removed.push(live.terminal.id);
        continue;
      }

      if (live.terminal.isDetachedFor(this.terminal.detachGraceMs, now)) {
        this.ender.end(live, 'viewerGone', END_TERMINAL_KILL_AFTER_MS);
        viewerGone.push(live.terminal.id);
      } else if (live.terminal.isIdleFor(this.terminal.idleTtlMs, now)) {
        this.ender.end(live, 'idleTimeout', END_TERMINAL_KILL_AFTER_MS);
        idleTimeout.push(live.terminal.id);
      }
    }

    return { viewerGone, idleTimeout, removed };
  }
}
