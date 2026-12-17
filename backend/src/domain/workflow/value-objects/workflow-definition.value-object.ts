import type { AutonomyTable } from './autonomy-profile';
import type { GitPolicy } from './git-policy';
import type { Condition } from '../services/condition';
import type { IssuePath } from './workflow-issue.value-object';
import type { WorkflowLimits } from './workflow-limits.value-object';

/** Where a step goes next: another step, the end, or a failure with its reason. */
export type StepTarget =
  | { readonly kind: 'step'; readonly step: string }
  | { readonly kind: 'end' }
  | { readonly kind: 'fail'; readonly reason: string };

/** One branch of a `next` list: the first one whose `when` holds decides; a `null` `when` is the otherwise. */
export interface StepBranch {
  readonly when: Condition | null;
  readonly target: StepTarget;
}

/**
 * What follows a step (proposal §6.2): one target — the next of the list when `next` is omitted,
 * the end when it was the last — or branches.
 */
export type NextRule =
  | { readonly kind: 'target'; readonly target: StepTarget }
  | { readonly kind: 'branches'; readonly branches: readonly StepBranch[] };

/** What a failure, or the last visit used up, does: fail the run, go on, or go to a step. */
export type FallbackRule = 'fail' | 'continue' | StepTarget;

/** One step of a workflow, resolved. */
export interface WorkflowStep {
  readonly name: string;
  readonly action: string;
  /** The fields of its action, as written — the action reads them (`prompt`, `message`, …). */
  readonly fields: Readonly<Record<string, unknown>>;
  readonly next: NextRule;
  readonly timeoutMs: number | null;
  readonly maxVisits: number;
  /** Whether `maxVisits` was written — a loop needs it said (S-31). */
  readonly maxVisitsSaid: boolean;
  readonly onError: FallbackRule;
  readonly onExhausted: FallbackRule;
  readonly notes: string | null;
  readonly remediations: readonly string[] | null;
  /** The steps of a `foreach` or a `repeat`, in their own order (plan 34). */
  readonly children: ReadonlyMap<string, WorkflowStep> | null;
  /** Where it is in the text. */
  readonly path: IssuePath;
}

/** A parameter of a manual run (§6.3): the form of the run is drawn from these. */
export interface WorkflowInput {
  readonly name: string;
  readonly type: string;
  readonly label: string;
  readonly defaultValue: unknown;
  readonly options: readonly string[];
  readonly required: boolean;
  readonly example: string | null;
}

/** What starts a run (§6.4): the fact, and the filter it must pass. */
export interface WorkflowTrigger {
  readonly on: string;
  readonly where: Readonly<Record<string, unknown>> | null;
  /** The rest of the trigger as written — the folder of `files.changed`, the `cron` of `schedule`. */
  readonly fields: Readonly<Record<string, unknown>>;
}

/** How many runs of a workflow are kept (§7.5): a count, or days. Enforced by plan 33. */
export type RunRetention =
  | { readonly kind: 'count'; readonly count: number }
  | { readonly kind: 'days'; readonly days: number };

/**
 * A workflow, as the text says it (plan 32, B-05): derived from the text, never written back — the
 * text is what is kept, comments and order included.
 */
/** The architect or the reviewer of a profile, as a workflow writes it over (plan 35, B-20). */
export interface ProfileResponderSettings {
  readonly engine?: string;
  readonly prompt?: string;
  readonly minConfidence?: 'low' | 'medium' | 'high';
  readonly model?: string;
  readonly effort?: string;
}

/** The two responders of a profile — `null` where the workflow keeps the product's. */
export interface ProfileResponders {
  readonly architect: ProfileResponderSettings | null;
  readonly reviewer: ProfileResponderSettings | null;
}

export interface WorkflowDefinition {
  readonly name: string;
  readonly description: string | null;
  readonly engine: string | null;
  /** The model and the effort of the workflow's agent, where a session of it names none. */
  readonly model: string | null;
  readonly effort: string | null;
  readonly trigger: WorkflowTrigger;
  readonly inputs: readonly WorkflowInput[];
  readonly limits: WorkflowLimits;
  /** The limits the text wrote — the rest are the defaults. */
  readonly limitsGiven: readonly string[];
  readonly notifyOn: readonly string[];
  /** The command that verifies a batch when its `verify` step names none (plan 34, B-12). */
  readonly verify: string | null;
  /** Who decides what in its runs (plan 34, B-22): the profile and the lines written over. */
  readonly autonomy: AutonomyTable;
  /** The architect and the reviewer of the profile, as the workflow writes them over (plan 35, B-20). */
  readonly responders: ProfileResponders;
  /** What its runs do with git (plan 34, B-20); `null` when it writes no `git`. */
  readonly git: GitPolicy | null;
  readonly runs: RunRetention | null;
  readonly steps: ReadonlyMap<string, WorkflowStep>;
  /** The first step of the list: where every run starts. */
  readonly entry: string;
}
