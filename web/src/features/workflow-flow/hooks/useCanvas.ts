import { useCallback, useEffect, useState } from 'react';

import type { AppError } from '@/shared/api/errors';
import { loadCanvas } from '../lib/canvas-loader';
import type { CanvasComponent } from '../lib/canvas-loader';

/** The canvas as a screen waits for it: loading, there, or failed with a way to try again. */
export interface CanvasState {
  readonly Canvas: CanvasComponent | null;
  readonly error: AppError | null;
  retry(): void;
}

/** Where the load of the chunk is: waiting, done, or failed. */
type Load =
  | { readonly kind: 'waiting' }
  | { readonly kind: 'done'; readonly Canvas: CanvasComponent }
  | { readonly kind: 'failed'; readonly error: AppError };

/**
 * The chunk of the canvas, asked for when a screen draws a flow (plan 36, S-07): once per page; a
 * failure says so, and "try again" asks again. A screen that left before the chunk came hears
 * nothing.
 */
export function useCanvas(): CanvasState {
  const [load, setLoad] = useState<Load>({ kind: 'waiting' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    const settle = (next: Load): void => {
      if (mounted) {
        setLoad(next);
      }
    };
    loadCanvas().then(
      (Canvas) => {
        settle({ kind: 'done', Canvas });
      },
      // `loadCanvas` fails only with the error it says.
      (error: unknown) => {
        settle({ kind: 'failed', error: error as AppError });
      },
    );
    return () => {
      mounted = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setLoad({ kind: 'waiting' });
    setAttempt((count) => count + 1);
  }, []);

  return {
    Canvas: load.kind === 'done' ? load.Canvas : null,
    error: load.kind === 'failed' ? load.error : null,
    retry,
  };
}
