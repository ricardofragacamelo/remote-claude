import { LogCursorInvalidError } from '../errors/log-cursor-invalid.error';

/** `<epoch>.<seq>`: a run of the backend, and a line of it. */
const SHAPE = /^([a-z0-9]{1,16})\.([1-9]\d{0,14})$/;

/**
 * Where a line is in the buffer of the backend's log (plan 18, B-08): the **epoch** of the process
 * that wrote it, and a sequence that only grows within it.
 *
 * Opaque to the client, which only sends one back. The epoch is what turns "the buffer went with
 * the restart" into a `reset` instead of a page that silently starts somewhere else: a cursor of
 * another epoch decodes fine and is never an error (S-15); one that does not decode is (S-16).
 */
export class LogCursor {
  private constructor(
    readonly epoch: string,
    readonly seq: number,
  ) {}

  /** The cursor of line `seq` of the run `epoch`. */
  static of(epoch: string, seq: number): LogCursor {
    return new LogCursor(epoch, seq);
  }

  /**
   * @throws {LogCursorInvalidError} malformed — not `<epoch>.<seq>`, or a sequence out of range
   */
  static parse(text: string): LogCursor {
    const match = SHAPE.exec(text);
    const seq = Number(match?.[2]);

    if (match?.[1] === undefined || !Number.isSafeInteger(seq)) {
      throw new LogCursorInvalidError();
    }

    return new LogCursor(match[1], seq);
  }

  /** Whether this cursor was handed out by the run `epoch`. */
  isOf(epoch: string): boolean {
    return this.epoch === epoch;
  }

  toString(): string {
    return `${this.epoch}.${String(this.seq)}`;
  }
}
