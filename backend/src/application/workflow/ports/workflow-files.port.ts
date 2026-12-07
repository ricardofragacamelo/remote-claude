/** A file of a workflow written into, or read from, a folder the allowlist opens (plan 32, B-32, B-33). */
export interface WorkflowFileWritten {
  readonly path: string;
  readonly etag: string;
}

/** What a workflow is written as, where, and over which version — `ifMatch` `null` where nothing is. */
export interface WorkflowFileToWrite {
  readonly userId: string;
  readonly workspace: string;
  readonly path: string;
  readonly text: string;
  readonly ifMatch: string | null;
}

/**
 * The `files` module, as the exchange of workflows reaches it — `workflow` never imports `files`:
 * its allowlist, its rule of never writing over a file without its version (D-31), its trail.
 */
export interface WorkflowFiles {
  /**
   * @throws whatever the folder refused with: not allowed (`403`), a file there (`409 FILE_EXISTS`)
   */
  write(file: WorkflowFileToWrite): Promise<WorkflowFileWritten>;

  /** The text of [path] in [workspace]. @throws as the folder refused */
  read(userId: string, workspace: string, path: string): Promise<string>;
}

/** One file of a `.zip`, as its entry names it. */
export interface ArchiveEntry {
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** The ceilings a `.zip` is read under (D-30). */
export interface ArchiveLimits {
  readonly entries: number;
  readonly unzippedBytes: number;
}

/** The `.zip` of an exchange of workflows. */
export interface WorkflowArchives {
  /**
   * The entries of [bytes], each counted as it expands.
   *
   * @throws {import('@domain/workflow').WorkflowImportTooLargeError} past a ceiling — nothing kept
   * @throws {import('@domain/workflow').WorkflowImportUnsupportedError} not a zip (`notYaml`), or an
   *   entry with an absolute path or `..` (`unsafeEntry`)
   */
  unzip(bytes: Uint8Array, limits: ArchiveLimits): Promise<readonly ArchiveEntry[]>;

  zip(files: readonly { readonly name: string; readonly text: string }[]): Promise<Uint8Array>;
}
