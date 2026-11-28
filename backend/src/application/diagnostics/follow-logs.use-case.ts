import type { LogEntry } from '@remote-claude/contracts';

import type { CancelScheduled, Scheduler } from '@application/shared';
import type { UserId } from '@domain/auth';
import { LogCursor, LogCursorInvalidError, LogFollowLimitError } from '@domain/diagnostics';
import type { LogFilter, LogFollowLimitScope } from '@domain/diagnostics';
import type { Clock, IdGenerator } from '@domain/shared';
import { compile } from './log-reading';
import type { CompiledFilter, LogReading } from './log-reading';
import type { HeldLogLine } from './ports/log-store.port';

/** The most lines one `diag.logs.appended` carries — the contract's ceiling (plan 18, B-36). */
export const LOG_FOLLOW_LINES_PER_FRAME = 500;

/** The most frames one follow sends a second (plan 18, B-36, R-08). */
export const LOG_FOLLOW_FRAMES_PER_SECOND = 4;

/**
 * The most lines one look of a follow walks — a filter that matches nothing must not make a look
 * walk the whole buffer, every quarter of a second; the next look goes on from where this one
 * stopped.
 */
export const LOG_FOLLOW_SCAN_PER_LOOK = 20_000;

/** The numbers a follow lives by. The two ceilings are configured (`RC_LOG_FOLLOW_*`). */
export interface LogFollowSettings {
  /** The most follows one connection holds at once. */
  readonly maxPerConnection: number;
  /** The most follows at once, over every connection. */
  readonly max: number;
  readonly linesPerFrame: number;
  readonly framesPerSecond: number;
  readonly scanPerLook: number;
}

/** What one `diag.logs.appended` says. */
export interface LogBatch {
  /** The new lines that match, oldest first, already redacted. */
  readonly entries: readonly LogEntry[];
  /** Where the follow is now. */
  readonly lastCursor: string;
  /** Matching lines that were not sent before these — `0` when none. */
  readonly gap: number;
}

/** Why a follow was reset — the contract's `reason`. */
export type LogFollowResetReason = 'restarted' | 'disabled';

/**
 * Where the batches of one follow go — one per `followId`, given by the transport, which numbers and
 * sends. A sink never throws.
 */
export interface LogFollowSink {
  /** Whether the connection behind it is still there. */
  readonly open: boolean;
  /**
   * Whether the connection holds more than it should already — the socket is not draining, and a
   * batch now would only queue behind the frames of the sessions (R-08).
   */
  behind(): boolean;
  appended(followId: string, batch: LogBatch): void;
  /** `restarted` and the follow goes on; `disabled` and it ends. */
  reset(followId: string, reason: LogFollowResetReason): void;
  /** The follow is gone, whichever way it went. */
  end(): void;
}

/** What `diag.logs.follow` asks for. */
export interface LogFollowRequest {
  readonly connectionId: string;
  readonly userId: UserId;
  readonly filter: LogFilter;
  /** The last line the client has; `null` for only what is written from now on. */
  readonly afterCursor: string | null;
  readonly sink: LogFollowSink;
}

/** The follow a request made. Nothing reaches its sink before {@link start}. */
export interface LogFollowing {
  readonly followId: string;
  /** The ack went out: from now on the follow delivers, beginning with everything it missed. */
  start(): void;
}

/** What the follower tells whoever watches it — the edge logs it. */
export interface LogFollowObserver {
  /** A look at a follow failed; the next one tries again. */
  failed(followId: string, error: unknown): void;
}

/** One `followId`. */
interface Follower {
  readonly followId: string;
  readonly connectionId: string;
  readonly sink: LogFollowSink;
  readonly compiled: CompiledFilter;
  /** The last line this follow looked at — sent, skipped or not matching. */
  after: number;
  /** Matching lines it owes the client a count of. */
  gap: number;
  started: boolean;
  /** The cursor it was asked from was of an earlier run: the first thing it says is so. */
  readonly restarted: boolean;
  /** When it last sent a batch, in milliseconds — what holds it to its frames a second. */
  sentAt: number | null;
}

/** What one look found for one follow. */
interface Look {
  readonly entries: readonly LogEntry[];
  readonly last: number;
  readonly matched: number;
}

/**
 * The live follow of the backend's log (plan 18, B-13, B-36, D-04) — the use case behind
 * `diag.logs.*`.
 *
 * **Pulled, never pushed.** Nothing runs on the path of a line being written: a look, a few times a
 * second, walks what each follow has not seen yet. **In batches, with ceilings, never a queue**: at
 * most {@link LogFollowSettings.linesPerFrame} lines a frame and
 * {@link LogFollowSettings.framesPerSecond} frames a second; what the buffer still holds waits for
 * the next look, and what left it before being sent is a `gap` (S-45). A connection that is not
 * draining is not written to: its follow skips to the newest line and owes the count as a `gap`, so
 * a burst of the log never delays a frame of a session on the same socket (S-129).
 *
 * Only an operator follows; the filter and the redaction are the page's ({@link LogReading}).
 */
export class FollowLogsUseCase {
  private readonly followers = new Map<string, Follower>();
  private readonly connections = new Map<string, Map<string, Follower>>();
  private timer: CancelScheduled | null = null;

  constructor(
    private readonly reading: LogReading,
    private readonly scheduler: Scheduler,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly settings: LogFollowSettings,
    private readonly observer: LogFollowObserver,
  ) {}

  /** How many follows there are, over every connection. */
  get subscriptions(): number {
    return this.followers.size;
  }

  /**
   * Follows the log for one connection.
   *
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   * @throws {LogCursorInvalidError} a cursor that does not decode, or a line this run never wrote
   * @throws {LogFollowLimitError} past the ceiling of the connection or of the server
   */
  follow(request: LogFollowRequest): LogFollowing {
    this.reading.requireOperator(request.userId);
    const from = this.startOf(request.afterCursor);
    this.refuseOverTheCeiling(request.connectionId);

    const follower: Follower = {
      followId: `l_${this.ids.next()}`,
      connectionId: request.connectionId,
      sink: request.sink,
      compiled: compile(request.filter),
      after: from.after,
      gap: 0,
      started: false,
      restarted: from.restarted,
      sentAt: null,
    };
    this.keep(follower);

    return {
      followId: follower.followId,
      start: () => {
        this.begin(follower);
      },
    };
  }

  /** Stops one follow of a connection. One it does not know is not an error (S-128). */
  unfollow(connectionId: string, followId: string): boolean {
    const follower = this.connections.get(connectionId)?.get(followId);

    if (follower === undefined) {
      return false;
    }

    this.drop(follower);
    return true;
  }

  /** Every follow of a connection that is gone (S-128); how many it had. */
  release(connectionId: string): number {
    const mine = [...(this.connections.get(connectionId)?.values() ?? [])];
    mine.forEach((follower) => {
      this.drop(follower);
    });
    return mine.length;
  }

  /** Where a follow starts, from the cursor it was asked from. */
  private startOf(afterCursor: string | null): { after: number; restarted: boolean } {
    const { lastSeq } = this.reading.store.stats();

    if (afterCursor === null) {
      return { after: lastSeq, restarted: false };
    }

    const cursor = LogCursor.parse(afterCursor);

    if (!cursor.isOf(this.reading.store.epoch)) {
      return { after: 0, restarted: true };
    }

    if (cursor.seq > lastSeq) {
      throw new LogCursorInvalidError();
    }

    return { after: cursor.seq, restarted: false };
  }

  /** The ceiling a new follow of this connection would go past — its own first, then the server's. */
  private refuseOverTheCeiling(connectionId: string): void {
    const { maxPerConnection, max } = this.settings;
    const held = this.connections.get(connectionId)?.size ?? 0;
    const crossed: readonly [number, LogFollowLimitScope] | null =
      held >= maxPerConnection
        ? [maxPerConnection, 'connection']
        : this.followers.size >= max
          ? [max, 'server']
          : null;

    if (crossed !== null) {
      throw new LogFollowLimitError(...crossed);
    }
  }

  private keep(follower: Follower): void {
    const mine = this.connections.get(follower.connectionId) ?? new Map<string, Follower>();
    mine.set(follower.followId, follower);
    this.connections.set(follower.connectionId, mine);
    this.followers.set(follower.followId, follower);
  }

  /** The ack went out: the follow says what it must, sends what it missed, and joins the looks. */
  private begin(follower: Follower): void {
    if (!follower.sink.open || !this.followers.has(follower.followId)) {
      // The socket went before the ack; its release found this one not yet started.
      this.drop(follower);
      return;
    }

    follower.started = true;

    if (!this.reading.store.stats().enabled) {
      follower.sink.reset(follower.followId, 'disabled');
      this.drop(follower);
      return;
    }

    if (follower.restarted) {
      follower.sink.reset(follower.followId, 'restarted');
    }

    this.lookAt(follower);
    this.schedule();
  }

  /** The next look at every follow — none while nobody follows. */
  private schedule(): void {
    if (this.timer !== null || this.followers.size === 0) {
      return;
    }

    this.timer = this.scheduler.after(this.intervalMs(), () => {
      this.timer = null;
      [...this.followers.values()]
        .filter((follower) => follower.started)
        .forEach((follower) => {
          this.lookAt(follower);
        });
      this.schedule();
    });
  }

  private intervalMs(): number {
    return Math.ceil(1_000 / this.settings.framesPerSecond);
  }

  /** One look at one follow. A failure is told, and the next look tries again. */
  private lookAt(follower: Follower): void {
    try {
      this.deliver(follower);
    } catch (error) {
      this.observer.failed(follower.followId, error);
    }
  }

  private deliver(follower: Follower): void {
    if (!follower.sink.open) {
      this.drop(follower);
      return;
    }

    const now = this.clock.now().getTime();
    const { lastSeq } = this.reading.store.stats();

    if (lastSeq <= follower.after || this.tooSoon(follower, now)) {
      return;
    }

    if (follower.sink.behind()) {
      this.skip(follower, lastSeq);
      return;
    }

    const lost = this.reading.store.lostAfter(follower.after);
    const look = this.look(follower, this.settings.linesPerFrame);
    const gap = follower.gap + lost;

    if (look.entries.length > 0 || gap > 0) {
      // Sent first, moved after: a batch that failed to go is looked at again, never lost.
      follower.sink.appended(follower.followId, {
        entries: look.entries,
        lastCursor: this.reading.cursorOf(look.last),
        gap,
      });
      follower.gap = 0;
      follower.sentAt = now;
    }

    follower.after = look.last;
  }

  /** Whether the follow sent a batch less than a frame's interval ago. */
  private tooSoon(follower: Follower, now: number): boolean {
    return follower.sentAt !== null && now - follower.sentAt < this.intervalMs();
  }

  /**
   * The connection is not draining: nothing is queued on it. The follow moves to the newest line,
   * and owes the count of what it skipped — the lines that matched, and the ones that left the
   * buffer before it could look at them.
   */
  private skip(follower: Follower, lastSeq: number): void {
    const lost = this.reading.store.lostAfter(follower.after);
    let skipped = 0;

    while (follower.after < lastSeq) {
      const look = this.look(follower, Infinity);
      skipped += look.matched;
      follower.after = look.last;
    }

    follower.gap += lost + skipped;
  }

  /**
   * The lines after where the follow is, up to `wanted` matches or a look's worth of walking — never
   * the follow's own echo.
   */
  private look(follower: Follower, wanted: number): Look {
    const entries: LogEntry[] = [];
    let last = follower.after;
    let walked = 0;
    let matched = 0;
    const keep = Number.isFinite(wanted);

    for (const line of this.reading.store.scan({ direction: 'forward', from: follower.after })) {
      if (matched === wanted || walked === this.settings.scanPerLook) {
        return { entries, last, matched };
      }

      walked += 1;
      last = line.seq;
      matched += this.consider(follower, line, keep ? entries : null);
    }

    return { entries, last: Math.max(last, this.reading.store.stats().lastSeq), matched };
  }

  /** `1` when the line matches the follow, and is kept when there is somewhere to keep it. */
  private consider(follower: Follower, line: HeldLogLine, into: LogEntry[] | null): number {
    if (line.echo) {
      return 0;
    }

    if (into === null) {
      return this.reading.matches(follower.compiled, line) ? 1 : 0;
    }

    const entry = this.reading.match(follower.compiled, line);
    if (entry === null) {
      return 0;
    }

    into.push(entry);
    return 1;
  }

  /** Lets a follow go; the last one stops the looks. */
  private drop(follower: Follower): void {
    const mine = this.connections.get(follower.connectionId);
    mine?.delete(follower.followId);

    if (mine?.size === 0) {
      this.connections.delete(follower.connectionId);
    }

    this.followers.delete(follower.followId);
    follower.sink.end();

    if (this.followers.size === 0) {
      this.timer?.();
      this.timer = null;
    }
  }
}
