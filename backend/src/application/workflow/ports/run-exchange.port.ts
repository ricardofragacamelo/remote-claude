import type { WorkflowRun } from '@remote-claude/contracts';

import type { StoredRun } from './workflow-run.repository';

/** A log of a run, as the list of a snapshot says it — never its content. */
export interface RunLogEntry {
  readonly name: string;
  /** Its size before it was compressed — what it will take in the package. */
  readonly size: number;
  readonly truncated: boolean;
}

/** The version of the workflow that ran, as it is kept: its text, byte for byte. */
export interface RunVersionText {
  readonly source: string;
  readonly contentHash: string;
}

/**
 * Everything an export reads of one run, seen at one instant (B-05, S-09): a transition written
 * meanwhile is seen whole or not at all, and a run the retention removes meanwhile is still read whole
 * (S-54) — the snapshot is a read-only `repeatable read` transaction, open until the export ends.
 */
export interface RunSnapshot {
  readonly run: StoredRun;
  readonly version: RunVersionText;
  readonly logs: readonly RunLogEntry[];
  /** The bytes of log [name], uncompressed, a piece at a time — never the whole log in memory (S-22). */
  log(name: string): AsyncIterable<Uint8Array>;
}

/** A snapshot held open: its transaction ends with [close]. */
export interface OpenRunSnapshot extends RunSnapshot {
  close(): Promise<void>;
}

/** What an export of many counts of each run before a byte leaves (B-10). */
export interface RunExportHead {
  readonly workflowName: string;
  readonly createdAt: Date;
  /** The record and its logs, as kept. */
  readonly size: number;
}

/** The snapshots of runs, scoped to their owner (B-05). */
export interface RunSnapshots {
  /**
   * The snapshot of [runId], its transaction open until [OpenRunSnapshot.close] — `null` when [runId]
   * is none of [userId]'s (S-07): somebody else's run and one that does not exist answer the same.
   */
  open(runId: string, userId: string): Promise<OpenRunSnapshot | null>;
  /** The heads of [ids] of [userId] — an id that is none of theirs is absent. */
  heads(ids: readonly string[], userId: string): Promise<ReadonlyMap<string, RunExportHead>>;
}

/** One file of an archive: its name, its bytes when the archive reaches it, and whether to deflate. */
export interface ArchiveFile {
  readonly name: string;
  readonly content: () => AsyncIterable<Uint8Array>;
  /** `false` for what is compressed already — a package inside the `.zip` of many. */
  readonly compress: boolean;
}

/** Writes a `.zip` as it goes (B-07): never whole in memory, nor in a file of the backend. */
export interface RunArchiveWriter {
  /**
   * A zip of [files], in their order, each stamped [mtime] — the same files give the same bytes
   * (D-06, S-21).
   */
  write(files: readonly ArchiveFile[], mtime: Date): AsyncIterable<Uint8Array>;
}

/** The words of a document the backend writes for a person (D-03): its own catalogue, by locale. */
export interface RunDocumentText {
  /** The language a document in [locale] is written in — `en` for one this build does not speak. */
  language(locale: string | null): string;
  /** The sentence [key] in [language], with [params] — named, never positional. */
  t(language: string, key: string, params?: Readonly<Record<string, string | number>>): string;
}

/** The report of a run in Markdown (B-08) — what an export serves and plan 37's `email.send` sends. */
export interface RunReportRenderer {
  /** [record] as Markdown, in [language]; the text of the user and the agent as data, never markup. */
  render(record: WorkflowRun, language: string, exportedAt: Date): string;
}

/** Where an export goes, as the use case writes it — the HTTP response, in the controller. */
export interface ExportTarget {
  /** Called once, right before the first byte: what the file is. */
  start(file: { readonly fileName: string; readonly contentType: string }): void;
  /** One piece; resolves when it may take the next. */
  write(chunk: Uint8Array): Promise<void>;
  /** The client went away: the reading stops (S-35). */
  readonly gone: boolean;
}

/** The ceilings of an export of many (D-07). */
export interface RunExportLimits {
  readonly runs: number;
  readonly bytes: number;
}
