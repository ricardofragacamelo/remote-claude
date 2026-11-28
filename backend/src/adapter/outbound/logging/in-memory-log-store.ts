import type { HeldLogLine, LogBufferStats, LogScan, LogStore } from '@application/diagnostics';
import { fitLogLine, headOf, isFollowEcho, isReserved, readLogLine } from '@domain/diagnostics';
import type { LogHead, LogRecord } from '@domain/diagnostics';
import type { Clock } from '@domain/shared';
import { LineQueue } from './line-queue';

/** The room kept apart for `warn`, `error` and `fatal` (plan 18, D-10). */
export const LOG_BUFFER_RESERVE_BYTES = 4 * 1024 * 1024;

/** The longest line kept whole (plan 18, D-10); a longer one is cut, never dropped. */
export const LOG_BUFFER_MAX_LINE_BYTES = 16 * 1024;

/** How big the buffer is. */
export interface LogBufferSettings {
  /** The ring of every line; `0` switches the buffer off. */
  readonly maxBytes: number;
  /** The reserve of `warn+` lines the ring pushed out. */
  readonly reserveBytes: number;
  readonly maxLineBytes: number;
}

/** One line as it is kept. */
interface Kept {
  readonly seq: number;
  readonly bytes: number;
  readonly head: LogHead;
  readonly echo: boolean;
  readonly text: string;
  readonly truncated: boolean;
}

/**
 * The backend's log in memory (plan 18, B-09, D-03, D-10): a ring under a ceiling in **bytes**, and
 * a reserve apart where a `warn`, an `error` or a `fatal` pushed out of the ring goes — so a flood of
 * `debug` never takes the last error with it (S-18). What leaves either for lack of room counts as
 * `evicted` (S-17).
 *
 * The append is synchronous, with no I/O, and its cost does not grow with what is held (S-46): it
 * reads the line once for its head, cuts it if it is over the ceiling per line (S-19), and pushes;
 * a line leaving is a shift. The reserve only ever holds lines older than the ring, so the held
 * lines are always in sequence order — the reserve, then the ring.
 */
export class InMemoryLogStore implements LogStore {
  readonly epoch: string;
  private readonly startedAt: Date;
  private readonly ring = new LineQueue<Kept>();
  private readonly reserve = new LineQueue<Kept>();
  private seq = 0;
  private evicted = 0;

  constructor(
    private readonly settings: LogBufferSettings,
    private readonly clock: Clock,
  ) {
    this.startedAt = clock.now();
    this.epoch = this.startedAt.getTime().toString(36);
  }

  get enabled(): boolean {
    return this.settings.maxBytes > 0;
  }

  append(text: string): void {
    if (!this.enabled) {
      return;
    }

    const line = text.endsWith('\n') ? text.slice(0, -1) : text;
    const record = readLogLine(line, this.clock.now());
    const fitted = fitLogLine(line, record, this.settings.maxLineBytes);

    this.seq += 1;
    this.ring.push({
      seq: this.seq,
      bytes: fitted.bytes,
      head: headOf(record),
      echo: isFollowEcho(record),
      text: fitted.text,
      truncated: fitted.truncated,
    });

    while (this.ring.bytes > this.settings.maxBytes) {
      this.leaveRing();
    }
  }

  *scan(scan: LogScan): Iterable<HeldLogLine> {
    const step = scan.direction === 'forward' ? this.after.bind(this) : this.before.bind(this);
    let next = step(scan.from);

    while (next !== undefined) {
      yield held(next);
      next = step(next.seq);
    }
  }

  lostAfter(seq: number): number {
    const ringStart = this.ring.first?.seq ?? this.seq + 1;
    const between = ringStart - seq - 1;

    if (between <= 0) {
      return 0;
    }

    return between - (this.reserve.length - this.reserve.firstAfter(seq));
  }

  stats(): LogBufferStats {
    const oldest = this.reserve.first ?? this.ring.first;

    return {
      enabled: this.enabled,
      bytes: this.ring.bytes + this.reserve.bytes,
      lines: this.ring.length + this.reserve.length,
      oldestAt: oldest === undefined ? null : new Date(oldest.head.timeMs),
      startedAt: this.startedAt,
      evicted: this.evicted,
      lastSeq: this.seq,
    };
  }

  /** The oldest line of the ring leaves it — to the reserve, when it is one the reserve keeps. */
  private leaveRing(): void {
    const leaving = this.ring.shift();

    if (leaving === undefined) {
      return;
    }

    if (!isReserved(leaving.head.level) || leaving.bytes > this.settings.reserveBytes) {
      this.evicted += 1;
      return;
    }

    this.reserve.push(leaving);
    while (this.reserve.bytes > this.settings.reserveBytes) {
      this.reserve.shift();
      this.evicted += 1;
    }
  }

  /** The held line right after `seq`. */
  private after(seq: number): Kept | undefined {
    const inReserve = this.reserve.at(this.reserve.firstAfter(seq));

    if (inReserve !== undefined) {
      return inReserve;
    }

    const ringStart = this.ring.first?.seq;
    if (ringStart === undefined) {
      return undefined;
    }

    return this.ring.at(Math.max(0, seq + 1 - ringStart));
  }

  /** The held line right before `seq`. */
  private before(seq: number): Kept | undefined {
    const ringStart = this.ring.first?.seq;

    if (ringStart !== undefined && seq - 1 >= ringStart) {
      return this.ring.at(Math.min(seq - 1, this.seq) - ringStart);
    }

    return this.reserve.at(this.reserve.firstAfter(seq - 1) - 1);
  }
}

/** A kept line as a reader meets it: decoded only if somebody asks. */
function held(kept: Kept): HeldLogLine {
  return {
    seq: kept.seq,
    head: kept.head,
    echo: kept.echo,
    decode: (): LogRecord => ({
      ...readLogLine(kept.text, new Date(kept.head.timeMs)),
      truncated: kept.truncated,
    }),
  };
}
