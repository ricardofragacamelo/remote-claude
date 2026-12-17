import { searchIndex, searchText } from '@/shared/lib/search-text';

/**
 * The search of the editor: opened to resume a run (plan 36, B-25), on a step, with the conversation
 * that wrote the workflow, or on a run that failed (plan 41, F3) — read by the router, here and not
 * in the editor's feature, whose barrel is a chunk of its own (S-06).
 */
export interface EditorSearch {
  readonly run?: string | undefined;
  readonly error?: number | undefined;
  readonly step?: string | undefined;
  /** The version the run ran. */
  readonly version?: number | undefined;
  readonly item?: number | undefined;
  /** A conversation with the assistant opened elsewhere, to go on with (plan 41, D-06). */
  readonly assistant?: string | undefined;
  /** A run that failed, for the assistant to explain (plan 41, D-11). */
  readonly diagnose?: string | undefined;
}

/** What `?run=…&error=…&step=…&version=…` says of a run to resume — the whole of it, or nothing. */
function readResume(search: Readonly<Record<string, unknown>>): EditorSearch {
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

/** The search of the editor: the run to resume, the step to open on, and what the assistant opens with. */
export function readEditorSearch(search: Readonly<Record<string, unknown>>): EditorSearch {
  const resume = readResume(search);
  const assistant = searchText(search['assistant']);
  const diagnose = searchText(search['diagnose']);
  const version = searchIndex(search['version']);
  // A step with no run to resume: the finding of a review, seen in the editor (plan 41, S-96).
  const step = search['run'] === undefined ? searchText(search['step']) : undefined;
  return {
    ...(step === undefined ? {} : { step }),
    ...(diagnose === undefined || version === undefined ? {} : { diagnose, version }),
    ...(assistant === undefined ? {} : { assistant }),
    ...resume,
  };
}

/** What the assistant of the editor opens with, as the search says — `null` for nothing. */
export function assistantEntryOf(search: EditorSearch): {
  readonly conversation?: string;
  readonly diagnose?: { readonly runId: string; readonly version: number };
} | null {
  const { assistant, diagnose, version } = search;
  if (diagnose !== undefined && version !== undefined) {
    return { diagnose: { runId: diagnose, version } };
  }
  return assistant === undefined ? null : { conversation: assistant };
}

/** The search of the editor opened on a run that failed (plan 41, B-14): the way back too, when there is one. */
export function diagnoseSearchOf(request: {
  readonly runId: string;
  readonly version: number;
  readonly resume: Parameters<typeof editorSearchOf>[0] | null;
}): EditorSearch {
  return {
    ...(request.resume === null ? {} : editorSearchOf(request.resume)),
    diagnose: request.runId,
    version: request.version,
  };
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
