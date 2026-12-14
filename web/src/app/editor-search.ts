import { searchIndex, searchText } from '@/shared/lib/search-text';

/**
 * The search of the editor opened to resume a run (plan 36, B-25) — read by the router, here and not
 * in the editor's feature, whose barrel is a chunk of its own (S-06).
 */
export interface EditorSearch {
  readonly run?: string | undefined;
  readonly error?: number | undefined;
  readonly step?: string | undefined;
  /** The version the run ran. */
  readonly version?: number | undefined;
  readonly item?: number | undefined;
}

/** What `?run=…&error=…&step=…&version=…` says — the whole of it, or nothing. */
export function readEditorSearch(search: Readonly<Record<string, unknown>>): EditorSearch {
  const run = searchText(search['run']);
  const error = searchIndex(search['error']);
  const step = searchText(search['step']);
  const version = searchIndex(search['version']);
  if (run === undefined || error === undefined || step === undefined || version === undefined) {
    return {};
  }
  const item = searchIndex(search['item']);
  return { run, error, step, version, ...(item === undefined ? {} : { item }) };
}

/** A panel of a run to go to: the run, and the search it opens with. */
export interface RunTarget {
  readonly runId: string;
  readonly search: Readonly<Record<string, unknown>>;
}

/** The editing for a run the search says, and the ways back to the run — `null` when none. */
export function resumingOf(search: EditorSearch): {
  readonly resuming: { readonly runId: string; readonly step: string; readonly version: number };
  back(version: number): RunTarget;
  readonly giveUp: RunTarget;
} | null {
  const { run, error, step, version, item } = search;
  if (run === undefined || error === undefined || step === undefined || version === undefined) {
    return null;
  }
  return {
    resuming: { runId: run, step, version },
    back: (saved) => ({
      runId: run,
      search: {
        tab: 'flow',
        node: step,
        ...(item === undefined ? {} : { item }),
        resume: error,
        version: saved,
      },
    }),
    giveUp: { runId: run, search: { tab: 'errors' } },
  };
}

/** The search of the editor opened from a run, to resume it (plan 36, B-25). */
export function editorSearchOf(request: {
  readonly runId: string;
  readonly error: number;
  readonly step: string;
  readonly version: number;
  readonly item: number | null;
}): EditorSearch {
  return {
    run: request.runId,
    error: request.error,
    step: request.step,
    version: request.version,
    ...(request.item === null ? {} : { item: request.item }),
  };
}
