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
  /**
   * The language of whoever activated it (plan 37, D-28) — what a run nobody started by hand writes
   * its generated text in. Absent or `null` before plan 37.
   */
  readonly locale?: string | null;
}

/** One time a version was on (plan 42, D-08): from when to when — `deactivatedAt` `null` while it is. */
export interface ActivationPeriod {
  readonly version: number;
  readonly activatedAt: Date;
  readonly deactivatedAt: Date | null;
  readonly reason: string | null;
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
  /** The most recent activation, current or ended — what may be turned on again unreviewed (D-68). */
  readonly lastActivation: ActivationRecord | null;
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

/** A workflow that is on: its owner, and the version that runs (B-17). */
export interface ActiveWorkflow {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly version: StoredVersion;
  /** The language of the activation in force (plan 37, D-28) — absent or `null` when none was said. */
  readonly locale?: string | null;
}

/** A trigger the global switch held (D-18): the fact, or the manual run, until it is lifted or expires. */
export interface HeldTrigger {
  readonly id: string;
  readonly userId: string;
  readonly workflowId: string;
  readonly eventId: string;
  /** What the trigger brought, and how deep the chain was. */
  readonly fact: Readonly<Record<string, unknown>>;
  /** Who ran it by hand, from where, with which inputs — `null` for an event. */
  readonly manual: Readonly<Record<string, unknown>> | null;
  readonly receivedAt: Date;
  readonly expiresAt: Date;
}

/** Deleting a workflow: gone, or only hidden while a run still uses one of its versions (S-52). */
export type RemovalOutcome = 'deleted' | 'hidden';

/**
 * The workflows of each person, in the database (plan 32, B-12, D-11, D-12). A version is never
 * updated; saving writes the next one in a transaction that locks the workflow (S-50).
 */
export interface WorkflowRepository {
  create(
    workflow: {
      readonly id: string;
      readonly userId: string;
      readonly name: string;
      /** The model of the product it carries the runs of (plan 34, B-28) — never listed. */
      readonly template?: string | null;
    },
    version: NewVersion,
  ): Promise<StoredWorkflow>;
  /** The workflow, if it is the user's and not deleted. */
  find(workflowId: string, userId: string): Promise<StoredWorkflow | null>;
  /** The workflow that carries the runs of the model [template] for [userId] (plan 34, B-28). */
  findTemplate(userId: string, template: string): Promise<StoredWorkflow | null>;
  /** The user's workflows — never the ones that carry a model's runs. */
  list(userId: string): Promise<readonly WorkflowListing[]>;
  /** Every version, newest first. */
  versions(workflowId: string): Promise<readonly StoredVersion[]>;
  /** How many runs used each version of a workflow, by its number (plan 36, S-91). */
  runsByVersion(workflowId: string): Promise<ReadonlyMap<number, number>>;
  version(workflowId: string, number: number): Promise<StoredVersion | null>;
  /** The version a run pinned, by its id — deleted workflow or not (§18). */
  versionById(versionId: string): Promise<StoredVersion | null>;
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
  /** Every time a version was on, newest first (plan 42, B-08). */
  activations(workflowId: string): Promise<readonly ActivationPeriod[]>;
  /** Ends the active version; `false` when none was active — nothing is written (S-64). */
  deactivate(workflowId: string, at: Date, by: string, reason: string): Promise<boolean>;
  remove(workflowId: string, at: Date): Promise<RemovalOutcome>;
  /** The global switch of [userId] (D-15). */
  paused(userId: string): Promise<boolean>;
  setPaused(userId: string, paused: boolean, at: Date): Promise<void>;
  /** How many triggers wait for the switch of [userId] to be lifted (D-18). */
  heldCount(userId: string): Promise<number>;
  /** Every workflow that is on, with its active version — what the trigger index is built from. */
  activeWorkflows(): Promise<readonly ActiveWorkflow[]>;
  /** One workflow, if it is on — not deleted, with an active version. */
  activeWorkflow(workflowId: string): Promise<ActiveWorkflow | null>;
  /** Holds [trigger] for the switch to be lifted; `duplicate` when its event was held already (S-257). */
  hold(trigger: HeldTrigger): Promise<'held' | 'duplicate'>;
  /** How many triggers one workflow holds. */
  heldCountOf(workflowId: string): Promise<number>;
  /** The triggers [userId] holds, in the order they arrived (S-256). */
  heldOf(userId: string): Promise<readonly HeldTrigger[]>;
  /** Lets one held trigger go; `false` when another drain took it first (S-257). */
  releaseHeld(id: string): Promise<boolean>;
  /** Lets go every trigger one workflow holds — it was turned off or deleted (S-259). */
  dropHeldOf(workflowId: string): Promise<number>;
  /** Lets go every held trigger past its time (S-255). */
  dropExpiredHeld(now: Date): Promise<number>;
}
