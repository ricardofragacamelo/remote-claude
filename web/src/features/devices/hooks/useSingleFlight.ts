import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { AppError } from '@/shared/api/errors';

/** A call that runs one at a time, and what the screen says of it. */
export interface SingleFlight<A extends readonly unknown[], R> {
  readonly inFlight: boolean;

  /** Why the last run failed — kept until the next run, or `reset`. */
  readonly error: AppError | null;

  /** Runs the call and answers what it answered — `null` when it failed, or one was already running. */
  run(...args: A): Promise<R | null>;
  reset(): void;
}

/**
 * One request at a time, for the writes of the devices screen — renaming, revoking (plan 17, B-20,
 * B-21): a second press while one runs asks nothing — the guard is a ref, set before the first
 * await, because two presses in the same tick both see a state that has not re-rendered yet — and a
 * failure is kept for the screen to say.
 */
export function useSingleFlight<A extends readonly unknown[], R>(
  call: (...args: A) => Promise<R>,
): SingleFlight<A, R> {
  const latest = useRef(call);
  const running = useRef(false);
  const [inFlight, setInFlight] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  useLayoutEffect(() => {
    latest.current = call;
  });

  const run = useCallback(async (...args: A): Promise<R | null> => {
    if (running.current) {
      return null;
    }

    running.current = true;
    setInFlight(true);
    setError(null);

    try {
      return await latest.current(...args);
    } catch (failure) {
      setError(failure as AppError);
      return null;
    } finally {
      running.current = false;
      setInFlight(false);
    }
  }, []);

  const reset = useCallback(() => {
    setError(null);
  }, []);

  return { inFlight, error, run, reset };
}
