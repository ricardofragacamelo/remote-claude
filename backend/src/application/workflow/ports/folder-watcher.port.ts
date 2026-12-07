/** One change in a watched folder: the path relative to it, and what happened to it. */
export interface FolderChange {
  readonly path: string;
  readonly change: 'created' | 'modified' | 'deleted';
}

/** A folder being watched — let go when the workflow is turned off. */
export interface FolderWatch {
  close(): void;
}

/**
 * Watching a folder of the backend's own (plan 32, D-09): alive with no screen open, unlike the
 * `workspace.watch` of a connection. `.git`, `node_modules` and what the `.gitignore` of the folder
 * ignores are left out (S-246).
 */
export interface FolderWatcher {
  /**
   * @param onChanges what changed, as the watcher saw it — the caller gathers it
   * @param onLost the folder went away, or could not be watched: the watch is over (S-247)
   */
  watch(
    folder: string,
    onChanges: (changes: readonly FolderChange[]) => void,
    onLost: () => void,
  ): FolderWatch;
}
