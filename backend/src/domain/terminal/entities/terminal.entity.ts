import type { UserId } from '@domain/auth';
import type { WorkspacePath } from '@domain/workspace';
import { InvalidTerminalTransitionError } from '../errors/invalid-terminal-transition.error';
import type { TerminalId } from '../value-objects/terminal-id.value-object';
import { canTransitionTerminal } from '../value-objects/terminal-status.value-object';
import type { TerminalStatus } from '../value-objects/terminal-status.value-object';

/**
 * Why a terminal ended. The contract carries the same six (plan 12, F0 · B-04).
 */
export type TerminalExitReason =
  'processExited' | 'closedByUser' | 'idleTimeout' | 'viewerGone' | 'disabled' | 'shutdown';

/** How the process ended — an exit code, or the signal that killed it. */
export interface TerminalExit {
  readonly code: number | null;
  readonly signal: string | null;
  readonly reason: TerminalExitReason;
}

/** What opening a terminal needs to know. */
export interface TerminalOpening {
  readonly id: TerminalId;
  readonly ownerId: UserId;
  readonly folder: WorkspacePath;
  readonly profile: string;
  readonly shell: string;
  readonly cols: number;
  readonly rows: number;
  readonly startedAt: Date;
}

/**
 * A live terminal — a shell outside `canUseTool`, the allowlist and the per-command trail
 * (ADR-017).
 *
 * It is a rule and no I/O, exactly like {@link import('@domain/session').Session}: the PTY, the
 * socket and the headless scrollback terminal are all somewhere else (adapter, F1 · B-08/B-10).
 * What lives here is "where does this terminal stand, and may it move from there?" — not
 * persisted, process state that dies with the process (D-06).
 */
export class Terminal {
  private inputBytes = 0;
  private outputBytes = 0;

  private constructor(
    readonly id: TerminalId,
    readonly ownerId: UserId,
    readonly folder: WorkspacePath,
    readonly profile: string,
    readonly shell: string,
    readonly startedAt: Date,
    private currentStatus: TerminalStatus,
    private currentCols: number,
    private currentRows: number,
    private exitInfo: TerminalExit | null,
    /** When it last moved to `detached`, or `null` while it is not — what the grace period measures from (B-11). */
    private detachedSince: Date | null,
    /** The last time a human typed into this terminal — never moved by output alone (D-06, B-11). */
    private inputAt: Date,
  ) {}

  /** A terminal that has been asked for and whose PTY is not up yet. */
  static open(opening: TerminalOpening): Terminal {
    return new Terminal(
      opening.id,
      opening.ownerId,
      opening.folder,
      opening.profile,
      opening.shell,
      opening.startedAt,
      'starting',
      opening.cols,
      opening.rows,
      null,
      null,
      opening.startedAt,
    );
  }

  get status(): TerminalStatus {
    return this.currentStatus;
  }

  get cols(): number {
    return this.currentCols;
  }

  get rows(): number {
    return this.currentRows;
  }

  /** Why and how it ended, or `null` while it has not. */
  get exit(): TerminalExit | null {
    return this.exitInfo;
  }

  /** What a terminal is — the fields the wire and the trail both name it by. */
  describe(): {
    readonly folder: string;
    readonly profile: string;
    readonly shell: string;
    readonly cols: number;
    readonly rows: number;
  } {
    return {
      folder: this.folder.value,
      profile: this.profile,
      shell: this.shell,
      cols: this.currentCols,
      rows: this.currentRows,
    };
  }

  get isExited(): boolean {
    return this.currentStatus === 'exited';
  }

  /** Whether this terminal belongs to `userId`. */
  isOwnedBy(userId: UserId): boolean {
    return this.ownerId.equals(userId);
  }

  /**
   * Moves the machine.
   *
   * Asking for the status it already has is a no-op, not an error — the same reasoning as
   * `Session.moveTo`: a caller that already knows where it stands is not wrong to say so again.
   *
   * @throws {InvalidTerminalTransitionError} when the move is not one the machine makes
   */
  moveTo(status: TerminalStatus): void {
    if (status === this.currentStatus) {
      return;
    }

    if (!canTransitionTerminal(this.currentStatus, status)) {
      throw new InvalidTerminalTransitionError(this.id.value, this.currentStatus, status);
    }

    this.currentStatus = status;
  }

  /**
   * Ends the terminal.
   *
   * Idempotent, like `Session.close`: `terminal.close` from its owner, the idle reaper, the
   * detach-grace sweep and the shutdown can all reach for the same terminal, and the **first**
   * reason is the one that sticks.
   */
  exitWith(exit: TerminalExit): void {
    if (this.isExited) {
      return;
    }

    this.currentStatus = 'exited';
    this.exitInfo = exit;
  }

  /**
   * Resizing to the size it already is never reports a change — no `SIGWINCH` to resend for it
   * (F1 · B-09).
   *
   * @returns whether the size actually changed
   */
  resize(cols: number, rows: number): boolean {
    if (cols === this.currentCols && rows === this.currentRows) {
      return false;
    }

    this.currentCols = cols;
    this.currentRows = rows;
    return true;
  }

  /** The last time a human typed into this terminal. Output alone never moves it (D-06). */
  get lastInputAt(): Date {
    return this.inputAt;
  }

  /**
   * Something was typed.
   *
   * Only ever moves forward, the same reasoning as `Session.recordActivity`: an event handled out
   * of order must not make a terminal look older than it is, because an older one is closer to
   * the idle TTL (B-11).
   */
  recordInput(at: Date, bytes = 0): void {
    this.inputBytes += bytes;
    if (at.getTime() > this.inputAt.getTime()) {
      this.inputAt = at;
    }
  }

  /** Output went to the watcher — counted, never kept (D-03): the trail says how much, not what. */
  recordOutput(bytes: number): void {
    this.outputBytes += bytes;
  }

  /** How many bytes were typed into this terminal, in all. */
  get bytesIn(): number {
    return this.inputBytes;
  }

  /** How many bytes the shell wrote out, in all. */
  get bytesOut(): number {
    return this.outputBytes;
  }

  /**
   * Nobody is watching any more — the clock the detach grace period measures from (D-06, B-11).
   *
   * A no-op from any status but `running`: a terminal already `detached` keeps the instant it
   * **first** lost its watcher, and one that is `starting` or `exited` has nothing to detach from.
   */
  detach(at: Date): void {
    if (this.currentStatus !== 'running') {
      return;
    }

    this.moveTo('detached');
    this.detachedSince = at;
  }

  /** Somebody is watching again — cancels the detach grace, wherever it stood (B-11). */
  reattach(): void {
    this.moveTo('running');
    this.detachedSince = null;
  }

  /**
   * Whether this terminal has had no watcher for at least `graceMs` (D-06, B-11).
   *
   * Reloading the page reattaches inside the grace window and this goes back to `false`; nothing
   * watching it at all past the window is "shell remote without an owner" — exactly what the grace
   * period exists to end.
   */
  isDetachedFor(graceMs: number, now: Date): boolean {
    return (
      this.currentStatus === 'detached' &&
      this.detachedSince !== null &&
      now.getTime() - this.detachedSince.getTime() >= graceMs
    );
  }

  /**
   * Whether this terminal has had no **human input** for at least `ttlMs` (D-06, B-11).
   *
   * A `tail -f` running alone, or a watcher merely looking at the screen, never resets this —
   * only `recordInput` does. Applies whether or not somebody currently watches: an idle shell in
   * a forgotten tab is exactly the case the TTL is for.
   */
  isIdleFor(ttlMs: number, now: Date): boolean {
    return (
      (this.currentStatus === 'running' || this.currentStatus === 'detached') &&
      now.getTime() - this.inputAt.getTime() >= ttlMs
    );
  }
}
