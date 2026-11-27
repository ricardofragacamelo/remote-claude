import { describe, expect, it } from 'vitest';

import {
  createInputPacer,
  ENVELOPE_RESERVE_BYTES,
  sliceForFrames,
} from '@/features/terminal/lib/input-pacer';

/** A scheduler the test fires by hand. */
function manual() {
  const pending: { body: () => void; delay: number; cancelled: boolean }[] = [];
  return {
    pending,
    schedule: (body: () => void, delay: number) => {
      const entry = { body, delay, cancelled: false };
      pending.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
    fire() {
      const next = pending.shift();
      if (next !== undefined && !next.cancelled) next.body();
    },
  };
}

describe('the keys of a terminal on their way out — plan 12, B-17', () => {
  it('sends the first key at once and coalesces what arrives before the next frame is allowed — S-129', () => {
    const sent: string[] = [];
    const clock = manual();
    const pacer = createInputPacer(
      (data) => sent.push(data),
      () => ({ maxFrameBytes: 65_536, maxFramesPerSecond: 20 }),
      clock.schedule,
    );

    pacer.push('l');
    pacer.push('s');
    pacer.push(' ');
    pacer.push('-la\r');

    expect(sent).toEqual(['l']);
    // Half of the 20 frames a second the connection may send — one frame each 100 ms.
    expect(clock.pending[0]?.delay).toBe(100);

    clock.fire();
    expect(sent).toEqual(['l', 's -la\r']);

    clock.fire();
    expect(sent).toHaveLength(2);
    pacer.push('x');
    expect(sent).toEqual(['l', 's -la\r', 'x']);
  });

  it('never sends faster than the announced rate, however fast the keys come — S-129', () => {
    const sent: string[] = [];
    const clock = manual();
    const pacer = createInputPacer(
      (data) => sent.push(data),
      () => ({ maxFrameBytes: 65_536, maxFramesPerSecond: 4 }),
      clock.schedule,
    );

    for (let key = 0; key < 200; key += 1) pacer.push('a');

    expect(sent).toHaveLength(1);
    expect(clock.pending).toHaveLength(1);
    expect(clock.pending[0]?.delay).toBe(500);
    clock.fire();
    expect(sent.join('')).toBe('a'.repeat(200));
  });

  it('slices a paste larger than a frame into frames that leave in order — S-130', () => {
    const sent: string[] = [];
    const clock = manual();
    const maxFrameBytes = ENVELOPE_RESERVE_BYTES + 100;
    const pacer = createInputPacer(
      (data) => sent.push(data),
      () => ({ maxFrameBytes, maxFramesPerSecond: 20 }),
      clock.schedule,
    );
    const paste = Array.from({ length: 1_000 }, (_, index) => String(index % 10)).join('');

    pacer.push(paste);
    while (clock.pending.length > 0) clock.fire();

    expect(sent.length).toBeGreaterThan(5);
    expect(sent.join('')).toBe(paste);
    for (const frame of sent) {
      expect(new TextEncoder().encode(JSON.stringify(frame)).length).toBeLessThanOrEqual(102);
    }
  });

  it('drops what was not sent once the terminal is gone, and sends nothing empty', () => {
    const sent: string[] = [];
    const clock = manual();
    const pacer = createInputPacer(
      (data) => sent.push(data),
      () => ({ maxFrameBytes: 65_536, maxFramesPerSecond: 20 }),
      clock.schedule,
    );

    pacer.push('');
    expect(sent).toEqual([]);
    pacer.push('a');
    pacer.push('b');
    pacer.dispose();
    clock.fire();
    pacer.push('c');

    expect(sent).toEqual(['a']);
    expect(clock.pending.every((entry) => entry.cancelled)).toBe(true);
  });
});

describe('slicing a text for frames', () => {
  it('counts what JSON escapes, and never cuts through a character', () => {
    expect(sliceForFrames('"\\\n\t', 4)).toEqual(['"\\', '\n\t']);
    expect(sliceForFrames('\u0001\u0002', 6)).toEqual(['\u0001', '\u0002']);
    expect(sliceForFrames('éé', 2)).toEqual(['é', 'é']);
    expect(sliceForFrames('€€', 3)).toEqual(['€', '€']);
    expect(sliceForFrames('😀😀', 4)).toEqual(['😀', '😀']);
    expect(sliceForFrames('😀', 1)).toEqual(['😀']);
    expect(sliceForFrames('', 10)).toEqual([]);
  });
});
