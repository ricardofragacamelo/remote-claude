import type { SessionAgent } from '@domain/workflow';
import type {
  Handoff,
  ItemLabelOrigin,
  ItemStatus,
  RunStatus,
  StepStatus,
  WaitKind,
} from '@domain/workflow';

/** One execution of a step, as the timeline keeps it (proposal §7.2). */
export interface RunStepRecord {
  readonly seq: number;
  readonly step: string;
  readonly action: string;
  readonly item: { readonly index: number; readonly value: string } | null;
  readonly visit: number;
  readonly attempt: number;
  readonly status: StepStatus;
  readonly startedAt: Date | null;
  readonly finishedAt: Date | null;
  /** A decimal string, in the unit of the run. */
  readonly cost: string | null;
  readonly session: {
    readonly id: string;
    readonly conversation: { readonly engine: string; readonly id: string } | null;
    readonly title: string | null;
    /** The folder it runs in — what opens it in its panel (plan 32, B-38); absent when unknown. */
    readonly workspace?: string | null;
    /** The agent it opened with, each value the one in force (plan 42, D-16); absent when unknown. */
    readonly agent?: SessionAgent | null;
  } | null;
  readonly prompt: string | null;
  readonly output: Readonly<Record<string, unknown>> | null;
  /** The error in the shape of §11.3. */
  readonly error: Readonly<Record<string, unknown>> | null;
  readonly guidance: string | null;
  readonly waitingFor: WaitKind | null;
}

/**
 * One batch of a run (plan 34, B-05): the loop it belongs to — by the entry of that step, so a loop
 * visited twice has batches of its own each time —, its place, who named it, where it stands, and
 * what it left.
 */
export interface RunItemRecord {
  readonly loop: string;
  readonly loopSeq: number;
  readonly index: number;
  /** The batch as written — `null` on an iteration of a `repeat`. */
  readonly label: string | null;
  readonly labelOrigin: ItemLabelOrigin;
  /** The value of the list, as it came — a text or an object. */
  readonly value: unknown;
  readonly status: ItemStatus;
  /** How many fixes it took. */
  readonly attempts: number;
  /** How many sessions it opened. */
  readonly visits: number;
  readonly startedAt: Date | null;
  readonly finishedAt: Date | null;
  readonly handoff: Handoff | null;
  readonly verification: Readonly<Record<string, unknown>> | null;
  readonly commit: Readonly<Record<string, unknown>> | null;
}

/** A control or a remediation applied to a run — who, from where, when, and how it went. */
export interface RunRemediationRecord {
  readonly id: string;
  readonly errorSeq: number | null;
  readonly action: string;
  readonly text: string | null;
  readonly by: string;
  readonly from: string | null;
  readonly at: Date;
  readonly outcome: 'applied' | 'succeeded' | 'failed' | null;
}

/** A decision of the box a run opened, and the step that opened it (D-13). */
export interface RunDecisionLink {
  readonly decisionId: string;
  readonly stepSeq: number;
  readonly step: string;
  readonly itemIndex: number | null;
}

/** What a run in `waiting` waits for, and until when (B-20). */
export interface RunWait {
  readonly kind: WaitKind;
  readonly reference: string | null;
  readonly until: Date | null;
}

/** A run about to be created, in `queued`. */
export interface NewRun {
  readonly id: string;
  readonly userId: string;
  readonly workflowId: string | null;
  readonly versionId: string;
  readonly version: number;
  readonly workflowName: string;
  readonly trigger: Readonly<Record<string, unknown>>;
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly depth: number;
  readonly parentRunId: string | null;
  readonly limits: Readonly<Record<string, unknown>>;
  readonly costUnit: string;
  readonly locale: string | null;
  readonly createdAt: Date;
  /**
   * The folder a run of work holds while it has not finished (plan 34, B-20, D-19): its workflow
   * writes `git` with no worktree. Absent or `null` for every other run.
   */
  readonly workFolder?: string | null;
}

/** What a run did with git (plan 34, B-20): where it works, on which branch. */
export interface RunGitState {
  /** `false`: the folder is no repository, and the run commits nothing (S-109). */
  readonly repository: boolean;
  /** The person's folder. */
  readonly origin: string;
  /** Where the run works: the folder, or its worktree (S-118). */
  readonly folder: string;
  readonly branch: string | null;
  readonly worktree: boolean;
}

/** The head of a run: what a list shows, without its timeline. */
export interface StoredRunHead extends NewRun {
  readonly origin: 'native' | 'imported';
  readonly status: RunStatus;
  readonly position: Readonly<Record<string, unknown>> | null;
  readonly costAmount: string;
  readonly sessions: number;
  readonly summary: string | null;
  /** What a person told the next batch (plan 34, B-17), until it starts — absent on a run of before. */
  readonly nextGuidance?: string | null;
  /** What it did with git, once it started its work (plan 34, B-20); absent before. */
  readonly git?: RunGitState | null;
  readonly startedAt: Date | null;
  readonly finishedAt: Date | null;
  /** What a transition names to say it read this state (S-56). */
  readonly rowVersion: number;
  /** Where an imported run came from (plan 33, D-28) — `null`, or absent, for one that ran here. */
  readonly imported?: RunImportOrigin | null;
}

/** Where an imported run came from, as `run@1` says it (plan 33). */
export interface RunImportOrigin {
  readonly originRunId: string;
  readonly importedAt: Date;
  readonly importedBy: string;
  readonly fileName: string | null;
}

/** A whole run: its head, its timeline in order of `seq`, what was applied to it, what it opened. */
export interface StoredRun extends StoredRunHead {
  readonly steps: readonly RunStepRecord[];
  /** Its batches, in order of their loop entry and index (plan 34) — empty for a run without. */
  readonly items: readonly RunItemRecord[];
  readonly remediations: readonly RunRemediationRecord[];
  readonly decisions: readonly RunDecisionLink[];
  readonly wait: RunWait | null;
}

/**
 * What one transition writes (B-13): the fields of the head it changes, the entries of the timeline
 * it adds or settles (by `seq`), the wait it sets (`null` clears it) and what it applied.
 */
export interface RunTransition {
  readonly status?: RunStatus;
  readonly position?: Readonly<Record<string, unknown>> | null;
  readonly costAmount?: string;
  /** The limits after a `raiseLimitAndContinue` (S-113). */
  readonly limits?: Readonly<Record<string, unknown>>;
  readonly sessions?: number;
  readonly summary?: string | null;
  /** The version the run goes on in (plan 34, `editAndResume`). */
  readonly versionId?: string;
  readonly version?: number;
  readonly nextGuidance?: string | null;
  readonly git?: RunGitState | null;
  readonly startedAt?: Date;
  readonly finishedAt?: Date | null;
  readonly steps?: readonly RunStepRecord[];
  /** The batches it adds or moves, by loop entry and index (plan 34). */
  readonly items?: readonly RunItemRecord[];
  /** The logs it keeps (plan 34, B-12), by name — one per verification and visit. */
  readonly logs?: readonly {
    readonly name: string;
    readonly bytes: Uint8Array;
    readonly size: number;
    readonly truncated: boolean;
  }[];
  readonly wait?: RunWait | null;
  readonly remediation?: RunRemediationRecord;
  readonly decision?: RunDecisionLink;
}

/** The key of a trigger: the same event never starts two runs of one workflow (S-57, S-87). */
export interface TriggerKey {
  readonly workflowId: string;
  readonly eventId: string;
}

/** What a page of runs is asked for: whose, which, and from where. */
export interface RunListQuery {
  readonly userId: string;
  readonly workflowId?: string;
  readonly status?: RunStatus;
  /** Only the runs that ran here, or only the imported ones (plan 33). */
  readonly origin?: 'native' | 'imported';
  readonly cursor: string | null;
  readonly limit: number;
}

/** A page of runs, newest first. */
export interface RunPage {
  readonly items: readonly StoredRunHead[];
  readonly nextCursor: string | null;
}

/**
 * The runs, in the database from start to end (plan 32, B-13, D-19). A transition is one method,
 * one transaction: a reader sees a run before or after it, never in the middle (§7.3).
 */
export interface WorkflowRunRepository {
  /** A run in `queued`, with its trigger key in the same transaction — `duplicate` when the key was there. */
  /**
   * @returns `busy` when another run that has not finished holds [run.workFolder] (S-117)
   */
  create(run: NewRun, key: TriggerKey | null): Promise<'created' | 'duplicate' | 'busy'>;
  /** The run a trigger key started — what a request repeated with its key answers (plan 34, S-173). */
  runOfKey(key: TriggerKey): Promise<string | null>;
  /** The run that has not finished and holds [folder] — what a `409` names (S-117). */
  holderOf(folder: string): Promise<string | null>;
  /** The whole run, when it is [userId]'s — or anybody's, for the engine (`null` [userId]). */
  read(runId: string, userId: string | null): Promise<StoredRun | null>;
  /**
   * Applies [change] if the run is still at [rowVersion]; the run as it is after, or `null` when
   * another transition got there first — the caller reads it again (S-56).
   *
   * @throws {WorkflowWorkspaceBusyError} it takes up again a folder another run holds now (S-117)
   */
  transition(runId: string, rowVersion: number, change: RunTransition): Promise<StoredRun | null>;
  list(query: RunListQuery): Promise<RunPage>;
  /** How many runs of [workflowId] were created since [since] — `maxRunsPerHour` (S-83). */
  countCreatedSince(workflowId: string, since: Date): Promise<number>;
  /**
   * What the last [limit] finished runs of [workflowId] cost, and how many batches each had — what the
   * preflight estimates a run by (plan 34, B-21, D-23). Newest first.
   */
  recentCosts(
    workflowId: string,
    limit: number,
  ): Promise<readonly { readonly cost: string; readonly batches: number }[]>;
  /** How many runs of [workflowId] are still in the engine's hands — `concurrency` (S-81, S-252). */
  activeCount(workflowId: string): Promise<number>;
  /** How many runs of [workflowId] have started and not ended — what `concurrency: queue` waits on. */
  startedCount(workflowId: string): Promise<number>;
  /** The run of [workflowId] that has waited in `queued` the longest, when there is one. */
  oldestQueued(workflowId: string): Promise<string | null>;
  /** Every run still in the engine's hands, oldest first — what the boot recovers (B-22). */
  activeRuns(): Promise<readonly StoredRunHead[]>;
  /** The runs waiting for [kind], oldest wait first — a slot that opened (S-132). */
  waitingFor(kind: WaitKind): Promise<readonly string[]>;
}
