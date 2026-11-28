/**
 * At most `limit` takes per key within the last `windowMs` — in memory, per process, like the frame
 * limiter of the socket (plan 18, D-16: "check again" six a minute per user; the active probe of an
 * engine, D-14).
 *
 * {@link take} checks and takes in one synchronous step, with no `await` between them: two requests
 * arriving together cannot both find the last slot free. A refusal costs no slot.
 */
export class SlidingWindowPace {
  private readonly taken = new Map<string, number[]>();

  /**
   * @param refuse the error of the refusal, with the limit and the whole seconds left to wait
   */
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly refuse: (limit: number, retryAfterSeconds: number) => Error,
  ) {}

  /**
   * Takes a slot of `key` at `now`, or refuses.
   *
   * @throws whatever `refuse` builds, when the window already holds `limit` takes of the key
   */
  take(key: string, now: Date): void {
    const at = now.getTime();
    const recent = (this.taken.get(key) ?? []).filter((instant) => at - instant < this.windowMs);
    const oldest = recent[0];

    if (oldest !== undefined && recent.length >= this.limit) {
      this.taken.set(key, recent);
      throw this.refuse(this.limit, Math.max(1, Math.ceil((oldest + this.windowMs - at) / 1_000)));
    }

    recent.push(at);
    this.taken.set(key, recent);
  }
}
