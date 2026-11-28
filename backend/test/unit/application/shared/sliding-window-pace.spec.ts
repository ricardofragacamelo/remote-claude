import { describe, expect, it } from 'vitest';

import { SlidingWindowPace } from '@application/shared';

class Refused extends Error {
  constructor(
    readonly limit: number,
    readonly retryAfterSeconds: number,
  ) {
    super('refused');
  }
}

const at = (ms: number): Date => new Date(Date.UTC(2026, 10, 28) + ms);

describe('SlidingWindowPace', () => {
  const pace = (): SlidingWindowPace =>
    new SlidingWindowPace(2, 60_000, (limit, seconds) => new Refused(limit, seconds));

  it('takes up to the limit inside the window, then refuses with the wait left', () => {
    const limiter = pace();
    limiter.take('a', at(0));
    limiter.take('a', at(10_000));

    let refusal: unknown;
    try {
      limiter.take('a', at(20_500));
    } catch (error) {
      refusal = error;
    }

    expect(refusal).toBeInstanceOf(Refused);
    expect(refusal).toMatchObject({ limit: 2, retryAfterSeconds: 40 });
  });

  it('keeps each key apart', () => {
    const limiter = pace();
    limiter.take('a', at(0));
    limiter.take('a', at(0));

    expect(() => {
      limiter.take('b', at(0));
    }).not.toThrow();
  });

  it('frees a slot as the oldest take leaves the window — at the window exactly, it passes', () => {
    const limiter = pace();
    limiter.take('a', at(0));
    limiter.take('a', at(1_000));

    expect(() => {
      limiter.take('a', at(60_000));
    }).not.toThrow();
    expect(() => {
      limiter.take('a', at(60_500));
    }).toThrow(Refused);
  });

  it('never asks to wait less than a second', () => {
    const limiter = pace();
    limiter.take('a', at(0));
    limiter.take('a', at(0));

    expect(() => {
      limiter.take('a', at(59_999));
    }).toThrow(expect.objectContaining({ retryAfterSeconds: 1 }));
  });
});
