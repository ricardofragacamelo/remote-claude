import { describe, expect, it } from 'vitest';

import { LineQueue } from '@adapter/outbound/logging/line-queue';

const item = (seq: number) => ({ seq, bytes: 10 });

describe('the queue of lines of the buffer — plan 18, B-09', () => {
  it('is empty, and says so, before anything', () => {
    const queue = new LineQueue();

    expect(queue.length).toBe(0);
    expect(queue.first).toBeUndefined();
    expect(queue.last).toBeUndefined();
    expect(queue.shift()).toBeUndefined();
    expect(queue.at(0)).toBeUndefined();
    expect(queue.firstAfter(5)).toBe(0);
  });

  it('pushes, shifts and finds by position and by sequence, counting bytes', () => {
    const queue = new LineQueue();
    [2, 4, 6, 8].forEach((seq) => {
      queue.push(item(seq));
    });

    expect(queue.shift()).toEqual(item(2));
    expect(queue.length).toBe(3);
    expect(queue.bytes).toBe(30);
    expect(queue.first).toEqual(item(4));
    expect(queue.last).toEqual(item(8));
    expect(queue.at(-1)).toBeUndefined();
    expect(queue.at(3)).toBeUndefined();
    expect([3, 4, 5, 8, 9].map((seq) => queue.firstAfter(seq))).toEqual([0, 1, 1, 3, 3]);
  });

  it('stays correct across the compaction of its front', () => {
    const queue = new LineQueue();
    for (let seq = 1; seq <= 5_000; seq += 1) queue.push(item(seq));
    for (let n = 0; n < 4_000; n += 1) queue.shift();

    expect(queue.length).toBe(1_000);
    expect(queue.first).toEqual(item(4_001));
    expect(queue.at(999)).toEqual(item(5_000));
    expect(queue.firstAfter(4_500)).toBe(500);
    expect(queue.bytes).toBe(10_000);
  });
});
