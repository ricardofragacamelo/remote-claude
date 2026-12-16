import type { CancelScheduled, Scheduler } from '@application/shared';

/** The longest a timer of Node waits — past it, `setTimeout` fires at once instead (24.8 days). */
export const MAX_TIMER_MS = 2_147_483_647;

/**
 * `setTimeout`, behind the port.
 *
 * The only place in the backend that arms a timer, for the same reason `SystemClock` is the only
 * place that reads the wall clock: a use case that called `setTimeout` itself could only be tested
 * by waiting, and the deadline this exists for is two minutes long.
 *
 * `unref()` so a pending permission cannot keep the process alive on its way out. A backend that
 * refused to exit for two minutes after a shutdown would be a backend nobody restarts willingly.
 */
export class SystemScheduler implements Scheduler {
  after(delayMs: number, task: () => void): CancelScheduled {
    // Never synchronously, even for a deadline already past: settling a request before its caller
    // has finished creating it would be a resolution arriving before the question.
    let timer: NodeJS.Timeout;
    const wait = (left: number): void => {
      // A limit of a run has no ceiling unless the installation sets one (plan 32, D-84): past the
      // longest timer, the wait goes on in another one.
      timer =
        left > MAX_TIMER_MS
          ? setTimeout(() => {
              wait(left - MAX_TIMER_MS);
            }, MAX_TIMER_MS)
          : setTimeout(task, Math.max(0, left));
      timer.unref();
    };
    wait(delayMs);

    return () => {
      clearTimeout(timer);
    };
  }
}
