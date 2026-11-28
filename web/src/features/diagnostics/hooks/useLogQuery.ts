import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';

import { AppError, toTransportError } from '@/shared/api/errors';
import { emptyView, logViewReducer } from '../lib/log-view';
import type { LogView } from '../lib/log-view';
import { fetchLogPage } from '../services/logs.service';
import type { PageAnchor } from '../services/logs.service';
import type { LogBatch, LogFilter, LogPage, LogResetReason } from '../types/logs';

/** The view of the backend's log a screen draws, and what it can ask of it. */
export interface LogQuery {
  readonly view: LogView;

  /** Bumped each time a first page lands — what a live follow starts again from. */
  readonly generation: number;
  readonly isLoadingOlder: boolean;
  readonly isLoadingNewer: boolean;

  /** Why the last "older" or "newer" failed; what is on screen stays. */
  readonly moreError: AppError | null;
  loadOlder(): void;
  loadNewer(): void;
  reload(): void;

  /** A lot of the live follow, into the same view. */
  append(batch: LogBatch): void;

  /** The live follow's buffer started again, or is off — a divider. */
  reset(reason: LogResetReason): void;
}

function asError(error: unknown): AppError {
  return error instanceof AppError ? error : toTransportError('diagnostics-logs');
}

/**
 * The backend's log for one filter, paged both ways (plan 18, B-16): the newest lines first, older
 * and newer ones by the cursors each answer hands out, and the lots of the live follow folded into
 * the same view by the same reducer. Every answer carries the key of the view it was asked for, and
 * the reducer drops one for a view that is no longer on screen — a page of the old filter that lands
 * after the filter changed is never mixed in (S-62).
 *
 * @param key the view — one string per filter (`logsSearchKey`)
 * @param enabled `false` while it is not known whether the person may read it
 */
export function useLogQuery(filter: LogFilter, key: string, enabled: boolean): LogQuery {
  const [view, dispatch] = useReducer(
    (state: LogView, action: Parameters<typeof logViewReducer>[1]) => logViewReducer(state, action),
    key,
    emptyView,
  );
  const [generation, setGeneration] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadingNewer, setLoadingNewer] = useState(false);
  const [moreError, setMoreError] = useState<AppError | null>(null);

  // Read by the callbacks when they run, never a reason to make them again.
  const current = useRef({ view, filter, key });
  const inFlight = useRef({ older: false, newer: false });

  useLayoutEffect(() => {
    current.current = { view, filter, key };
  });

  // A new view, or another try of this one, starts from nothing — said during the render, so the
  // screen never draws the old one's rows under the new filter.
  const asked = `${key}|${String(attempt)}`;
  const [shownAsk, setShownAsk] = useState(asked);

  if (shownAsk !== asked) {
    setShownAsk(asked);
    dispatch({ type: 'load', key });
    setMoreError(null);
  }

  useEffect(() => {
    if (!enabled) {
      return;
    }

    fetchLogPage(current.current.filter).then(
      (page) => {
        dispatch({ type: 'page', key, page });
        setGeneration((value) => value + 1);
      },
      (error: unknown) => {
        dispatch({ type: 'failed', key, error: asError(error) });
      },
    );
    // The filter is the key's: a new key is a new filter, and the same key the same one.
  }, [key, enabled, attempt]);

  const more = useCallback(
    (side: 'older' | 'newer', anchor: PageAnchor | null, setBusy: (busy: boolean) => void) => {
      if (anchor === null || inFlight.current[side]) {
        return;
      }

      const asked = current.current.key;
      inFlight.current[side] = true;
      setBusy(true);
      setMoreError(null);

      const done = (): void => {
        inFlight.current[side] = false;
        setBusy(false);
      };

      fetchLogPage(current.current.filter, anchor).then(
        (page: LogPage) => {
          done();
          dispatch({ type: side, key: asked, page });
        },
        (error: unknown) => {
          done();
          setMoreError(current.current.key === asked ? asError(error) : null);
        },
      );
    },
    [],
  );

  const loadOlder = useCallback(() => {
    const before = current.current.view.prevCursor;
    more('older', before === null ? null : { before }, setLoadingOlder);
  }, [more]);

  const loadNewer = useCallback(() => {
    const { nextCursor, lastCursor } = current.current.view;
    const after = nextCursor ?? lastCursor;
    more('newer', after === null ? null : { after }, setLoadingNewer);
  }, [more]);

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const append = useCallback((batch: LogBatch) => {
    dispatch({ type: 'appended', key: current.current.key, batch, at: new Date().toISOString() });
  }, []);

  const reset = useCallback((reason: LogResetReason) => {
    dispatch({ type: 'reset', key: current.current.key, reason, at: new Date().toISOString() });
  }, []);

  // Between a new filter and its first effect, the view of the old one is not this one's.
  const shown = useMemo(() => (view.key === key ? view : emptyView(key)), [view, key]);

  return useMemo(
    () => ({
      view: shown,
      generation,
      isLoadingOlder: loadingOlder,
      isLoadingNewer: loadingNewer,
      moreError,
      loadOlder,
      loadNewer,
      reload,
      append,
      reset,
    }),
    [
      shown,
      generation,
      loadingOlder,
      loadingNewer,
      moreError,
      loadOlder,
      loadNewer,
      reload,
      append,
      reset,
    ],
  );
}
