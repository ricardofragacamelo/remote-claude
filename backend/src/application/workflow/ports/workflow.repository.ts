import type { LocatedIssue } from '../validate-workflow';

/** Where a version came from (§17.2). */
export type VersionOrigin = 'editor' | 'import' | 'template' | 'restore';

/** A version about to be written — the next number is the repository's to give. */
export interface NewVersion {
  readonly id: string;
  readonly source: string;
  readonly contentHash: string;
  readonly format: string;
  /** The structure the text says — kept so the engine never reads YAML again. */
  readonly parsed: Readonly<Record<string, unknown>> | null;
  readonly valid: boolean;
  readonly errors: readonly LocatedIssue[];
  readonly warnings: readonly LocatedIssue[];
  readonly origin: VersionOrigin;
  readonly importedFileName: string | null;
  readonly createdAt: Date;
  readonly createdBy: string;
}

/** A version written: immutable, numbered. */
export interface StoredVersion extends NewVersion {
  readonly workflowId: string | null;
  readonly number: number;
}

/** The active version of a workflow, and who activated it when. */
export interface ActivationRecord {
  readonly version: number;
  readonly contentHash: string;
  readonly activatedAt: Date;
  readonly activatedBy: string;
}

/** A workflow, with its latest version and the active one. */
export interface StoredWorkflow {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly latest: StoredVersion;
  readonly active: ActivationRecord | null;
}

/** One workflow in the list. */
export interface WorkflowListing {
  readonly id: string;
  readonly name: string;
  readonly latest: StoredVersion;
  /** The active version, when there is one — its validity is re-read by the caller. */
  readonly active: StoredVersion | null;
  readonly lastRun: {
    readonly id: string;
    readonly status: string;
    readonly startedAt: Date | null;
  } | null;
  readonly updatedAt: Date;
}

/** Saving a text as the next version (B-12): written, the same text as the latest, or another saved first. */
export type SaveOutcome =
  | { readonly kind: 'created'; readonly workflow: StoredWorkflow }
  | { readonly kind: 'unchanged'; readonly workflow: StoredWorkflow }
  | { readonly kind: 'stale'; readonly current: StoredVersion };

/** Deleting a workflow: gone, or only hidden while a run still uses one of its versions (S-52). */
export type RemovalOutcome = 'deleted' | 'hidden';

/**
 * The workflows of each person, in the database (plan 32, B-12, D-11, D-12). A version is never
 * updated; saving writes the next one in a transaction that locks the workflow (S-50).
 */
export interface WorkflowRepository {
  create(
    workflow: { readonly id: string; readonly userId: string; readonly name: string },
    version: NewVersion,
  ): Promise<StoredWorkflow>;
  /** The workflow, if it is the user's and not deleted. */
  find(workflowId: string, userId: string): Promise<StoredWorkflow | null>;
  list(userId: string): Promise<readonly WorkflowListing[]>;
  /** Every version, newest first. */
  versions(workflowId: string): Promise<readonly StoredVersion[]>;
  version(workflowId: string, number: number): Promise<StoredVersion | null>;
  /**
   * [version] as the next one, unless [expected] — the number the client read — is no longer the
   * latest, or the text is the latest's already. `null` [expected]: whatever the latest is.
   */
  saveVersion(
    workflowId: string,
    expected: number | null,
    name: string,
    version: NewVersion,
  ): Promise<SaveOutcome>;
  /** Makes [activation] the active one; the one that was active, if any, ends with it. */
  activate(
    workflowId: string,
    activation: { readonly id: string } & ActivationRecord,
  ): Promise<void>;
  /** Ends the active version; `false` when none was active — nothing is written (S-64). */
  deactivate(workflowId: string, at: Date, by: string, reason: string): Promise<boolean>;
  remove(workflowId: string, at: Date): Promise<RemovalOutcome>;
  /** The global switch of [userId] (D-15). */
  paused(userId: string): Promise<boolean>;
  setPaused(userId: string, paused: boolean, at: Date): Promise<void>;
  /** How many triggers wait for the switch of [userId] to be lifted (D-18). */
  heldCount(userId: string): Promise<number>;
}
