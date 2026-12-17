/**
 * Steps that run one after the other, in the order they were asked: the next starts when the last
 * one settled, failed or not. A failure is its caller's, never the next step's.
 */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(step: () => Promise<T>): Promise<T> {
    const next = this.tail.then(step);
    this.tail = next.catch(() => undefined);
    return next;
  }
}
