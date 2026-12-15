/**
 * The history of the edits of a text (plan 40, B-17; D-12): one entry per edit, with its words — a
 * key and its params, translated when drawn —, the versions of the text it covers, and which one the
 * text is at now. Typing is one entry per pause. Going to an entry is undoing or redoing on the text's
 * own stack, so the list and Ctrl+Z never part (R-03).
 */

/** What an entry says: a key of `workflowEditor.history` and its params. */
export interface HistoryWords {
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>>;
}

export interface HistoryEntry {
  readonly words: HistoryWords;
  /** Every version of the text the entry covers — the last is the one after it. */
  readonly versions: readonly number[];
  /** When it was last added to — what the pause of typing is measured from. */
  readonly at: number;
  readonly typing: boolean;
}

export interface HistoryState {
  readonly entries: readonly HistoryEntry[];
  /** The entry the text is at now. */
  readonly current: number;
}

/** The pause that ends one entry of typing and starts another (D-12). */
export const TYPING_PAUSE_MS = 2_000;

/** The most entries kept: past it, the oldest go — the first, the text opened, stays. */
export const HISTORY_CEILING = 500;

export const TYPED: HistoryWords = { key: 'workflowEditor.history.typed' };
export const OPENED: HistoryWords = { key: 'workflowEditor.history.opened' };

/** The history of a text just opened at [version]. */
export function openedHistory(version: number): HistoryState {
  return { entries: [{ words: OPENED, versions: [version], at: 0, typing: false }], current: 0 };
}

/** The entry that covers [version] — `-1` when none does. */
function entryOf(state: HistoryState, version: number): number {
  return state.entries.findIndex((entry) => entry.versions.includes(version));
}

/**
 * The history once the text is at [version]: an undo or a redo moves to the entry that covers it; a
 * change of its own — [words] given, or typing — cuts what was undone and adds an entry, or adds the
 * version to the typing going on when it is within the pause.
 */
export function changed(
  state: HistoryState,
  change: {
    readonly version: number;
    readonly words: HistoryWords | null;
    readonly now: number;
    /** The text has something to redo — the change was an undo, not an edit. */
    readonly undone: boolean;
  },
): HistoryState {
  const known = entryOf(state, change.version);
  if (change.words === null && (known !== -1 || change.undone)) {
    return known === -1 ? state : { ...state, current: known };
  }
  const kept = state.entries.slice(0, state.current + 1);
  const last = kept.at(-1) as HistoryEntry;
  if (change.words === null && last.typing && change.now - last.at < TYPING_PAUSE_MS) {
    const grown = { ...last, versions: [...last.versions, change.version], at: change.now };
    return { entries: [...kept.slice(0, -1), grown], current: kept.length - 1 };
  }
  const entry: HistoryEntry = {
    words: change.words ?? TYPED,
    versions: [change.version],
    at: change.now,
    typing: change.words === null,
  };
  const entries = capped([...kept, entry]);
  return { entries, current: entries.length - 1 };
}

/** [entries] within the ceiling: the first kept, the oldest after it gone. */
function capped(entries: readonly HistoryEntry[]): readonly HistoryEntry[] {
  if (entries.length <= HISTORY_CEILING) {
    return entries;
  }
  return [entries[0] as HistoryEntry, ...entries.slice(entries.length - HISTORY_CEILING + 1)];
}

/** The steps from the entry the text is at to [target]: negative undoes, positive redoes. */
export function stepsTo(state: HistoryState, target: number): number {
  return target - state.current;
}

/** The version the text is at once at [target] — what going there undoes or redoes towards. */
export function versionOf(state: HistoryState, target: number): number | null {
  return state.entries[target]?.versions.at(-1) ?? null;
}
