import { create } from 'zustand';

export interface TraceDestinationState {
  /**
   * Opens the backend's lines of a `traceId` — set while somebody who may read them is signed in,
   * `null` otherwise: then a trace can only be copied and handed to whoever operates.
   */
  readonly open: ((traceId: string) => void) | null;

  /**
   * Offers (or withdraws, with `null`) the way to the lines of a trace.
   *
   * @returns what takes it back, if it is still the one offered
   */
  offer(open: ((traceId: string) => void) | null): () => void;
}

/**
 * Where a `traceId` of an error leads (plan 18, B-20): the shared error state shows the trace and
 * asks here whether there is somewhere to see it. The feature that owns the logs offers the way —
 * only to an operator —, and the shared state never imports a feature (web/02).
 */
export const useTraceDestination = create<TraceDestinationState>((set, get) => ({
  open: null,
  offer: (open) => {
    set({ open });
    return () => {
      if (get().open === open) {
        set({ open: null });
      }
    };
  },
}));
