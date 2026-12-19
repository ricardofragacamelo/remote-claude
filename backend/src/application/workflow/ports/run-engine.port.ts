import type { RunStatus } from '@domain/workflow';
import type { StoredRun } from './workflow-run.repository';

/** What the engine asks of the sessions a run opened (plan 32, B-21, B-22). */
export interface RunSessions {
  /** Stops the turn in course of [sessionId] — a ceiling passed in the middle of it (S-104). */
  interrupt(sessionId: string): Promise<void>;
  /** Whether a conversation of [engine] can be opened again (S-109). */
  canResume(engine: string): boolean;
}

/** The notices a workflow may ask for in `notifyOn` (§6.6; plan 32, B-24). */
export const RUN_NOTICE_KINDS = [
  'runStarted',
  'runPaused',
  'runStopped',
  'runFinished',
  'runFailed',
  'budget80',
  // A batch done or failed (plan 34, B-09).
  'itemDone',
  'itemFailed',
] as const;

export type RunNoticeKind = (typeof RUN_NOTICE_KINDS)[number];

/** A notice of a run — metadata only: its name, its counts, never what a step said (S-120). */
export interface RunNotice {
  readonly kind: RunNoticeKind;
  readonly runId: string;
  readonly userId: string;
  readonly workflowName: string;
  /** How many steps ran. */
  readonly steps: number;
  /**
   * The batch a notice of a batch is about: its place, and its label only when a person wrote it
   * (D-07) — what an agent wrote never goes in a push.
   */
  readonly item?: { readonly index: number; readonly label: string | null };
}

/**
 * Where the engine says what happened — the log, the bus and the notices (plan 32, B-24). Callbacks,
 * because `application/` has no logger and none of these may hold the run: each is fire and forget.
 */
/** What a transition touched, beyond the head: the entries it wrote, and whether it applied a control. */
export interface RunTouched {
  /** The `seq` of each entry of the timeline it added or settled. */
  readonly steps: readonly number[];
  readonly remediation: boolean;
  /** The batches it added or moved, by loop entry and index (plan 34). */
  readonly items?: readonly { readonly loopSeq: number; readonly index: number }[];
}

export interface RunEvents {
  /** A transition was written: from [from] to what [run] is now, and what it touched. */
  transitioned(run: StoredRun, from: RunStatus, reason: string, touched: RunTouched): void;
  /** A handler is called, and what it came to. */
  acting(run: StoredRun, step: string, action: string): void;
  acted(run: StoredRun, step: string, outcome: string): void;
  /** The run reached `succeeded`, `failed` or `stopped` — once, by the transition that did it (S-122). */
  finished(run: StoredRun): void;
  /** A notice the workflow asked for in `notifyOn` (S-120). */
  notice(notice: RunNotice): void;
  /** Work on a run that nobody waited for threw — a deadline, a fact, a drive kicked off. */
  crashed(runId: string, error: unknown): void;
}

/**
 * The facts of the workflows the account trail keeps (plan 32, B-24, S-118). The controls of a run
 * (`workflow.controlled`) come with them, in F5.
 */
export type WorkflowTrailKind =
  | 'workflow.activated'
  | 'workflow.deactivated'
  | 'workflow.triggered'
  | 'workflow.remediated'
  | 'workflow.controlled'
  | 'workflow.exported'
  | 'workflow.imported'
  | 'workflow.importRefused'
  | 'workflow.run.exported'
  | 'workflow.run.imported'
  | 'workflow.verified'
  | 'workflow.committed'
  | 'workflow.builderOpened'
  | 'workflow.builderProposed'
  | 'workflow.builderClosed'
  | 'workflow.delivered'
  | 'workflow.scheduleMissed';

/** One fact for the trail: who, about what, and the metadata — never a prompt or a text. */
export interface WorkflowTrailEntry {
  readonly userId: string;
  readonly kind: WorkflowTrailKind;
  /** The workflow, or the run. */
  readonly subjectId: string;
  /** The workflow's name. */
  readonly subjectLabel: string;
  readonly details: Readonly<Record<string, string | number | boolean | null>>;
  readonly at: Date;
}

/** The account trail, through the `audit` module. A failure there fails the gesture (as every trail write). */
export interface WorkflowTrail {
  record(entry: WorkflowTrailEntry): Promise<void>;
}
