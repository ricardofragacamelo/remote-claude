import { describe, expect, it, vi } from 'vitest';

import { FrameCoalescer, splitByUtf8ByteLimit } from '@adapter/outbound/terminal/frame-coalescer';

describe('splitByUtf8ByteLimit', () => {
  it('keeps everything when it already fits', () => {
    expect(splitByUtf8ByteLimit('hello', 100)).toEqual({ head: 'hello', rest: '' });
  });

  it('splits ASCII at the byte limit exactly', () => {
    expect(splitByUtf8ByteLimit('abcdef', 3)).toEqual({ head: 'abc', rest: 'def' });
  });

  it('never splits a multi-byte character in half', () => {
    // 'é' is 2 bytes in UTF-8 — a limit that lands mid-character keeps it whole on the next side.
    const result = splitByUtf8ByteLimit('aé', 2);

    expect(result.head).toBe('a');
    expect(result.rest).toBe('é');
    expect(Buffer.byteLength(result.head, 'utf8')).toBeLessThanOrEqual(2);
  });

  it('never splits a surrogate pair (an emoji outside the BMP)', () => {
    const emoji = '😀'; // 4 bytes UTF-8, a surrogate pair in UTF-16
    const result = splitByUtf8ByteLimit(`a${emoji}`, 2);

    expect(result.head).toBe('a');
    expect(result.rest).toBe(emoji);
    expect([...result.rest]).toHaveLength(1);
  });
});

describe('FrameCoalescer — plan 12, D-05', () => {
  it('coalesces several quick pushes into one flush after the window', () => {
    vi.useFakeTimers();
    const flushes: string[] = [];
    const coalescer = new FrameCoalescer(10, 1_000, (chunk) => flushes.push(chunk));

    coalescer.push('a');
    coalescer.push('b');
    coalescer.push('c');
    expect(flushes).toEqual([]);

    vi.advanceTimersByTime(10);
    expect(flushes).toEqual(['abc']);
    vi.useRealTimers();
  });

  it('flushes immediately, without waiting for the window, once past the frame ceiling', () => {
    vi.useFakeTimers();
    const flushes: string[] = [];
    const coalescer = new FrameCoalescer(1_000, 3, (chunk) => flushes.push(chunk));

    coalescer.push('abcdef');
    // The overflowing prefix goes out at once; what is left (within the ceiling) still waits
    // for the window, same as any other push.
    expect(flushes).toEqual(['abc']);

    vi.advanceTimersByTime(1_000);
    expect(flushes).toEqual(['abc', 'def']);
    vi.useRealTimers();
  });

  it('starts a new window after each flush, never losing what arrives afterwards', () => {
    vi.useFakeTimers();
    const flushes: string[] = [];
    const coalescer = new FrameCoalescer(10, 1_000, (chunk) => flushes.push(chunk));

    coalescer.push('first');
    vi.advanceTimersByTime(10);
    coalescer.push('second');
    vi.advanceTimersByTime(10);

    expect(flushes).toEqual(['first', 'second']);
    vi.useRealTimers();
  });

  it('dispose() flushes whatever is buffered, even before the window elapses', () => {
    vi.useFakeTimers();
    const flushes: string[] = [];
    const coalescer = new FrameCoalescer(1_000, 1_000, (chunk) => flushes.push(chunk));

    coalescer.push('pending');
    coalescer.dispose();

    expect(flushes).toEqual(['pending']);
    vi.useRealTimers();
  });

  it('never calls the flush callback for nothing when there is nothing buffered', () => {
    const flush = vi.fn();
    const coalescer = new FrameCoalescer(10, 1_000, flush);

    coalescer.dispose();

    expect(flush).not.toHaveBeenCalled();
  });

  it('makes progress even with a ceiling smaller than one code point', () => {
    vi.useFakeTimers();
    const flushes: string[] = [];
    const coalescer = new FrameCoalescer(10, 1, (chunk) => flushes.push(chunk));

    coalescer.push('😀x');
    // '😀' (4 bytes) is flushed immediately, past the ceiling; 'x' waits for the window.
    expect(flushes).toEqual(['😀']);

    vi.advanceTimersByTime(10);
    expect(flushes).toEqual(['😀', 'x']);
    vi.useRealTimers();
  });

  it('holds what it buffered until released, then flushes it — S-56', () => {
    vi.useFakeTimers();
    try {
      const flushed: string[] = [];
      const coalescer = new FrameCoalescer(10, 4, (chunk) => flushed.push(chunk));

      coalescer.push('ab');
      coalescer.hold();
      coalescer.push('cdefgh');
      vi.advanceTimersByTime(100);
      expect(flushed).toEqual([]);

      coalescer.release();
      expect(flushed).toEqual(['abcd']);
      vi.advanceTimersByTime(10);
      expect(flushed).toEqual(['abcd', 'efgh']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('released with nothing buffered, flushes nothing', () => {
    const flushed: string[] = [];
    const coalescer = new FrameCoalescer(10, 4, (chunk) => flushed.push(chunk));

    coalescer.hold();
    coalescer.release();

    expect(flushed).toEqual([]);
  });
});
