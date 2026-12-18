/**
 * One action per key every interval — in memory (plan 17, D-06; extracted for the test mail of plan
 * 37, B-07).
 *
 * {@link take} checks and takes the slot in one synchronous step, with no `await` between the two:
 * two requests for the same key arriving together cannot both find it free, so exactly one goes and
 * the other is refused. Expired slots are dropped as new ones are taken, so the map holds at most the
 * keys used in the last interval. Per process: a second backend would have its own, and the worst
 * that does is let one more through.
 */
export class IntervalThrottle {
  private readonly lastTaken = new Map<string, number>();

  /**
   * @param refuse the error a refusal throws, given the whole seconds left to wait
   */
  constructor(
    private readonly intervalMs: number,
    private readonly refuse: (retryAfterSeconds: number) => Error,
  ) {}

  /**
   * Takes the slot of `key` at `now`, or refuses — at the interval exactly, it passes.
   *
   * @throws the error of `refuse`, inside the interval
   */
  take(key: string, now: Date): void {
    const at = now.getTime();
    this.forgetExpired(at);

    const last = this.lastTaken.get(key);
    if (last !== undefined && at - last < this.intervalMs) {
      throw this.refuse(Math.ceil((last + this.intervalMs - at) / 1_000));
    }

    this.lastTaken.set(key, at);
  }

  private forgetExpired(at: number): void {
    for (const [key, last] of this.lastTaken) {
      if (at - last >= this.intervalMs) {
        this.lastTaken.delete(key);
      }
    }
  }
}
