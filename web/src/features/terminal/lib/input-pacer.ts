/** How a delay is scheduled — injected, so a test drives time instead of waiting for it. */
export type PacerScheduler = (body: () => void, delayMs: number) => () => void;

/** What the pacer needs to know of the server, as `connection.ready` announced it. */
export interface PacerLimits {
  readonly maxFrameBytes: number;
  readonly maxFramesPerSecond: number;
}

/** What a server says when it said nothing readable — the values this repository ships with. */
export const FALLBACK_LIMITS: PacerLimits = { maxFrameBytes: 65_536, maxFramesPerSecond: 20 };

/**
 * What the envelope of a `terminal.input` takes besides its text — its id, trace, timestamp and the
 * terminal's id — with room to spare: a frame past `maxFrameBytes` is refused whole.
 */
export const ENVELOPE_RESERVE_BYTES = 1_024;

/**
 * The share of the connection's rate the keys of one terminal may take: the same socket carries the
 * agent's sessions, and a terminal typed into fast must never get it closed with `4429` (plan 12,
 * D-05).
 */
export const RATE_SHARE = 0.5;

/** What JSON writes with a backslash and one letter. */
const SHORT_ESCAPES: ReadonlySet<string> = new Set(['"', '\\', '\n', '\r', '\t', '\b', '\f']);

/** The UTF-8 length of a code point, by the first code point each length starts at. */
const UTF8_STEPS: readonly [number, number][] = [
  [0x10000, 4],
  [0x800, 3],
  [0x80, 2],
];

/** What one character weighs once it is inside the JSON of a frame, in bytes. */
function frameBytes(char: string): number {
  if (SHORT_ESCAPES.has(char)) return 2;

  const code = Number(char.codePointAt(0));

  if (code < 0x20) return 6;
  return UTF8_STEPS.find(([from]) => code >= from)?.[1] ?? 1;
}

/**
 * A text cut into pieces whose frame stays under the ceiling — in order, and never through a
 * character: a surrogate pair stays whole (the contract's `data` is whole characters).
 */
export function sliceForFrames(textToSlice: string, budgetBytes: number): string[] {
  const slices: string[] = [];
  let current = '';
  let used = 0;

  for (const char of textToSlice) {
    const weight = frameBytes(char);

    if (used + weight > budgetBytes && current !== '') {
      slices.push(current);
      current = '';
      used = 0;
    }

    current += char;
    used += weight;
  }

  if (current !== '') {
    slices.push(current);
  }

  return slices;
}

/** The keys of one terminal, on their way to the server. */
export interface InputPacer {
  /** Text the person typed or pasted — sent in order, coalesced and sliced. */
  push(text: string): void;

  /** Drops what was not sent yet — the terminal is gone. */
  dispose(): void;
}

/**
 * Keeps one terminal's keys under the rate the server announced (plan 12, B-17, S-129, S-130).
 *
 * The first key after a pause leaves at once — typing never feels late. What arrives while a frame
 * is not allowed yet is **coalesced** into the next one; a paste larger than a frame is **sliced**
 * into frames that leave in order, one per interval. Nothing is ever dropped or reordered.
 */
export function createInputPacer(
  send: (data: string) => void,
  limits: () => PacerLimits,
  schedule: PacerScheduler,
): InputPacer {
  const queue: string[] = [];
  let cancel: (() => void) | null = null;
  let disposed = false;

  const budget = (): number => Math.max(64, limits().maxFrameBytes - ENVELOPE_RESERVE_BYTES);

  const interval = (): number =>
    Math.ceil(1_000 / Math.max(1, limits().maxFramesPerSecond * RATE_SHARE));

  const tick = (): void => {
    cancel = null;
    const next = queue.shift();

    if (next === undefined || disposed) {
      return;
    }

    send(next);
    cancel = schedule(tick, interval());
  };

  return {
    push(text) {
      if (disposed || text === '') {
        return;
      }

      // What waits last is topped up first: the keys typed while a frame was not allowed yet ride
      // in the next one, as long as it stays under the ceiling.
      const last = queue.pop() ?? '';
      queue.push(...sliceForFrames(last + text, budget()));

      if (cancel === null) {
        tick();
      }
    },
    dispose() {
      disposed = true;
      queue.length = 0;
      cancel?.();
      cancel = null;
    },
  };
}
