import type { UserId } from '@domain/auth';
import { Terminal, TerminalLimitReachedError, TerminalNotFoundError } from '@domain/terminal';
import type { TerminalId, TerminalLimits } from '@domain/terminal';
import { assertWithinTerminalLimits } from '@domain/terminal';
import type { PtyHandle } from './ports/pty.port';
import type { TerminalMirror } from './ports/terminal-mirror.port';

/** A live terminal: the PTY behind it, and the headless mirror a reattach reads a snapshot from. */
export interface LiveTerminal {
  readonly terminal: Terminal;
  readonly handle: PtyHandle;
  readonly mirror: TerminalMirror;
}

/**
 * The terminals that are running, in memory — exactly {@link import('@application/session').SessionRegistry}'s
 * shape, for the same reason: a terminal is a PTY, a native handle and a set of listeners, none of
 * which survive a restart (plan 12, D-06, B-09).
 *
 * It owns both ceilings (D-06) because it is the only thing that knows how many of each there are
 * — one per caller, one for the installation. A terminal of somebody else never counts against the
 * caller's own, and the installation's ceiling counts everyone.
 *
 * Unlike `SessionRegistry`, an entry is **not** removed the instant its PTY exits: `terminal.close`
 * sent twice has to answer `command.accepted` both times (S-75), which needs the entry still
 * there to say "already gone" rather than "never existed". Removing it is the detach-grace and
 * idle sweep's job (B-11), not this one's.
 */
export class TerminalRegistry {
  private readonly live = new Map<string, LiveTerminal>();
  private readonly reservedByUser = new Map<string, number>();
  private reservedTotal = 0;

  constructor(private readonly limits: TerminalLimits) {}

  /** How many terminals of `userId` count against their own ceiling right now. */
  countFor(userId: UserId): number {
    return this.runningCountFor(userId) + (this.reservedByUser.get(userId.value) ?? 0);
  }

  /** The installation's ceiling — what the health of plan 18 reads the count against. */
  get ceiling(): number {
    return this.limits.maxConcurrent;
  }

  /** How many terminals count against the installation's ceiling right now, everyone included. */
  get countTotal(): number {
    return this.runningCount() + this.reservedTotal;
  }

  /**
   * Entries that already exited do not count against either ceiling, even though they stay in
   * `live` for `close` to answer idempotently on (S-75): a closed terminal is not a running one,
   * and nothing opens against its slot until the sweep that removes it (B-11) runs anyway.
   */
  private runningCountFor(userId: UserId): number {
    let count = 0;
    for (const entry of this.live.values()) {
      if (entry.terminal.isOwnedBy(userId) && !entry.terminal.isExited) {
        count += 1;
      }
    }
    return count;
  }

  private runningCount(): number {
    let count = 0;
    for (const entry of this.live.values()) {
      if (!entry.terminal.isExited) {
        count += 1;
      }
    }
    return count;
  }

  /**
   * Takes one slot of each ceiling, before anything is spawned.
   *
   * Synchronous and ahead of any `await`, like `SessionRegistry.reserve` — two opens of the same
   * user racing each other must never both see one slot left and both spawn (S-76). The caller
   * releases the slot in a `finally`.
   *
   * @throws {TerminalLimitReachedError} either ceiling is already at its limit
   */
  reserve(userId: UserId): void {
    assertWithinTerminalLimits(
      { ofCaller: this.countFor(userId), total: this.countTotal },
      this.limits,
    );

    this.reservedByUser.set(userId.value, (this.reservedByUser.get(userId.value) ?? 0) + 1);
    this.reservedTotal += 1;
  }

  /** Gives a reservation back. Never takes a count below zero. */
  release(userId: UserId): void {
    const current = this.reservedByUser.get(userId.value) ?? 0;

    if (current <= 1) {
      this.reservedByUser.delete(userId.value);
    } else {
      this.reservedByUser.set(userId.value, current - 1);
    }

    this.reservedTotal = Math.max(0, this.reservedTotal - 1);
  }

  /** Puts a spawned terminal in, consuming the reservation it was opened under. */
  add(entry: LiveTerminal, ownerId: UserId): void {
    this.release(ownerId);
    this.live.set(entry.terminal.id.value, entry);
  }

  find(id: TerminalId): LiveTerminal | null {
    return this.live.get(id.value) ?? null;
  }

  /**
   * The terminal, if this user may act on it.
   *
   * Not found and not-yours answer alike — `TerminalNotFoundError`, never `FORBIDDEN` — so a
   * terminal of somebody else stays unreachable rather than merely refused: confirming it exists
   * is its own small leak.
   *
   * @throws {TerminalNotFoundError} no live terminal has that id, or it belongs to somebody else
   */
  require(id: TerminalId, userId: UserId): LiveTerminal {
    const entry = this.find(id);

    if (entry === null || !entry.terminal.isOwnedBy(userId)) {
      throw new TerminalNotFoundError();
    }

    return entry;
  }

  /**
   * The terminal, if it is this user's **and still running** — what attaching, writing and
   * resizing all need (S-72): a terminal that already exited stays in the registry for `close` to
   * answer `command.accepted` on (S-75), but nothing else may act on a shell that is no longer there.
   *
   * @throws {TerminalNotFoundError} no live terminal has that id, it belongs to somebody else, or
   *   it has already exited
   */
  requireLive(id: TerminalId, userId: UserId): LiveTerminal {
    const entry = this.require(id, userId);

    if (entry.terminal.isExited) {
      throw new TerminalNotFoundError();
    }

    return entry;
  }

  /** Forgets a terminal. Forgetting one that is not there is not an error. */
  remove(id: TerminalId): void {
    this.live.delete(id.value);
  }

  /** Every live terminal — for a listing, or for the shutdown hook to close them all (B-11). */
  all(): readonly LiveTerminal[] {
    return [...this.live.values()];
  }
}

// `TerminalLimitReachedError` is re-exported here only in spirit — `assertWithinTerminalLimits`
// already throws it; the import above exists so the `@throws` doc tag above resolves, not so this
// module re-exports the class itself.
export type { TerminalLimitReachedError };
