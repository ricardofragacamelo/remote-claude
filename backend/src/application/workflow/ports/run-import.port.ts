import type { WorkflowRun } from '@remote-claude/contracts';

import type { WorkflowRunImportRejectedError } from '@domain/workflow';
import type { NewVersion } from './workflow.repository';
import type { StoredRunHead } from './workflow-run.repository';

/** The ceilings an import reads under (D-07) — each one measured, never read from the file. */
export interface RunImportLimits {
  /** The upload, as it arrives. */
  readonly uploadBytes: number;
  /** One entry of a zip, uncompressed. */
  readonly entryBytes: number;
  /** Every entry of the file, uncompressed, together — packages of a `.zip` of many included. */
  readonly unzippedBytes: number;
  /** Every entry of the file, together. */
  readonly entries: number;
  /** How much one entry may expand over its compressed size. */
  readonly ratio: number;
  /** A log, as this installation keeps it — past it, cut like a native one (D-16). */
  readonly logBytes: number;
}

/** The files of one package, read: the run, the version that ran when it came, the logs by name. */
export interface PackageFiles {
  readonly run: Uint8Array;
  readonly workflow: Uint8Array | null;
  readonly logs: ReadonlyMap<string, Uint8Array>;
  /** Its size, uncompressed. */
  readonly bytes: number;
}

/** One package of a file: read, or refused with the rules it broke. */
export type ReadPackage =
  | { readonly fileName: string; readonly files: PackageFiles }
  | { readonly fileName: string; readonly refused: WorkflowRunImportRejectedError };

/** What a file holds: one package — a package, or a `.run.yaml` alone —, or many (D-15). */
export type ImportArchive =
  | { readonly kind: 'one'; readonly package: ReadPackage }
  | { readonly kind: 'many'; readonly packages: readonly ReadPackage[] };

/** Reads an uploaded file as hostile input (B-12): by its content, its size measured as it expands. */
export interface RunArchiveReader {
  /**
   * @throws {WorkflowRunImportMediaTypeError} neither a zip nor text
   * @throws {WorkflowRunImportRejectedError} a `.zip` that cannot be read at all, or past a ceiling
   *   of the whole file
   */
  read(fileName: string, bytes: Uint8Array, limits: RunImportLimits): Promise<ImportArchive>;
}

/** A problem of a record against the schema of its format: where — the path —, never the value. */
export interface RunSchemaIssue {
  readonly field: string;
}

/** The schema of `run@1`, strict (B-13): a field it does not have is refused too. */
export interface RunRecordSchema {
  check(value: unknown): readonly RunSchemaIssue[];
}

/** The conversations of this installation (B-17): whether one an imported run names can be read here. */
export interface RunConversations {
  available(conversation: { readonly engine: string; readonly id: string }): Promise<boolean>;
}

/** A log of an imported run, as it will be kept: cut at this installation's ceiling when it must. */
export interface ImportedLog {
  readonly bytes: Uint8Array;
  /** Its size as it came. */
  readonly size: number;
  readonly truncated: boolean;
}

/** One package about to be written (B-15): the record, the version that ran, the logs, the ids. */
export interface ImportedRunDraft {
  readonly id: string;
  readonly userId: string;
  readonly fileName: string;
  readonly importedAt: Date;
  /** The sha256 of the record, parsed and canonical (D-12). */
  readonly contentHash: string;
  readonly record: WorkflowRun;
  /** The version to reuse by its hash, or to write loose (no workflow) when the user has none. */
  readonly version: NewVersion;
  readonly logs: ReadonlyMap<string, ImportedLog>;
  /** An id of this installation for each decision and each remediation of the record, in order. */
  readonly decisionIds: readonly string[];
  readonly remediationIds: readonly string[];
}

/** What writing a package did. */
export type ImportSaved =
  | { readonly kind: 'created'; readonly run: StoredRunHead }
  | { readonly kind: 'already'; readonly runId: string };

/** Where imported runs are written (B-15). */
export interface RunImportStore {
  /** The runs of [userId] imported from [originRunId], with their content hash. */
  importsOf(
    userId: string,
    originRunId: string,
  ): Promise<readonly { readonly runId: string; readonly contentHash: string }[]>;
  /**
   * [draft] in one transaction — the version reused by its hash or written loose, the run, its
   * timeline, decisions, remediations and logs — or nothing (S-89). `already` when the same package
   * got there first, even at the same instant (S-93).
   */
  save(draft: ImportedRunDraft): Promise<ImportSaved>;
}

/** Who is told a run came in (B-15): the screens watching every run of its owner. */
export interface RunImportNotices {
  imported(userId: string, run: StoredRunHead): void;
}
