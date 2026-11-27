/**
 * Coalesces a shell's raw output into fewer, larger frames (plan 12, D-05): a program that writes
 * a byte at a time would otherwise cost one `terminal.output` event per byte.
 */

/**
 * The largest prefix of `text` whose UTF-8 encoding fits in `limitBytes`, and what is left over.
 *
 * Split on a code point, never in the middle of one: `Array.from` iterates by code point, which
 * keeps a surrogate pair (anything outside the Basic Multilingual Plane — most emoji) whole.
 */
export function splitByUtf8ByteLimit(
  text: string,
  limitBytes: number,
): { readonly head: string; readonly rest: string } {
  let head = '';
  let bytes = 0;

  for (const codePoint of text) {
    const next = bytes + Buffer.byteLength(codePoint, 'utf8');
    if (next > limitBytes) {
      return { head, rest: text.slice(head.length) };
    }
    head += codePoint;
    bytes = next;
  }

  return { head: text, rest: '' };
}

/**
 * Buffers pushed text and flushes it — on a short timer, or sooner when it has grown past the
 * per-frame ceiling — to a single callback. Nothing is dropped: a push past the ceiling flushes
 * everything it can and keeps buffering the rest.
 */
export class FrameCoalescer {
  private buffer = '';
  private timer: NodeJS.Timeout | null = null;
  private held = false;

  constructor(
    private readonly windowMs: number,
    private readonly maxFrameBytes: number,
    private readonly onFlush: (chunk: string) => void,
  ) {}

  push(data: string): void {
    this.buffer += data;
    this.schedule();
  }

  /**
   * Stops flushing until {@link release} — the half of a pause that the PTY alone cannot do (D-05,
   * S-56): what the PTY had already read when it was paused waits here instead of going out on the
   * next tick, onto a socket that is already backed up.
   */
  hold(): void {
    this.held = true;
    this.clearTimer();
  }

  /** Flushes again, starting with whatever waited while held. */
  release(): void {
    this.held = false;
    this.schedule();
  }

  /** Stops the timer and flushes whatever is buffered — the close path uses this. */
  dispose(): void {
    this.clearTimer();
    this.flushAll();
  }

  private schedule(): void {
    if (this.held) {
      return;
    }

    this.flushOverflow();

    if (this.buffer.length > 0 && this.timer === null) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.flushAll();
      }, this.windowMs);
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private flushOverflow(): void {
    while (Buffer.byteLength(this.buffer, 'utf8') > this.maxFrameBytes) {
      const { head, rest } = splitByUtf8ByteLimit(this.buffer, this.maxFrameBytes);

      // A ceiling smaller than one code point's own bytes (never a real configuration — frame
      // ceilings are kilobytes) would otherwise flush nothing and loop forever. One code point
      // over the ceiling beats a backend that never returns.
      if (head.length === 0) {
        // `rest` cannot be empty here: `head` is empty only because the very first code point of
        // `this.buffer` already exceeded the ceiling, and `this.buffer` was non-empty to begin
        // with (the `while` condition needs a positive byte length).
        const [first] = rest;
        const codePoint = first as string;
        this.buffer = rest.slice(codePoint.length);
        this.onFlush(codePoint);
        continue;
      }

      this.buffer = rest;
      this.onFlush(head);
    }
  }

  private flushAll(): void {
    if (this.buffer.length === 0) {
      return;
    }
    const chunk = this.buffer;
    this.buffer = '';
    this.onFlush(chunk);
  }
}
