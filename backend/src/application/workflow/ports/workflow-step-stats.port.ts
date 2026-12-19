/** Which runs the statistics count (plan 42, D-06, D-17). */
export interface StepStatsQuery {
  /** The most recent finished runs counted, 1 to 50. */
  readonly runs: number;
  /** Only the runs of this version — `null` for every one. */
  readonly version: number | null;
  /** Only the runs fired by this trigger (`manual`, `schedule`, `session.closed`…) — `null` for any. */
  readonly trigger: string | null;
}

/** The numbers of a step — of every run counted, or of those with one agent. */
export interface StepNumbers {
  readonly runs: number;
  readonly failures: number;
  readonly avgDurationMs: number | null;
  readonly p90DurationMs: number | null;
  /** Decimal strings, in the unit of the runs. */
  readonly avgCost: string | null;
  readonly costStdDev: string | null;
  readonly p90Cost: string | null;
}

/** One row of the statistics: a step, and — when [agent] is there — one agent of it. */
export interface StepStatsRow extends StepNumbers {
  readonly step: string;
  /** `null` on the row of every agent together. */
  readonly agent: {
    readonly engine: string | null;
    readonly model: string | null;
    readonly effort: string | null;
  } | null;
  readonly lastFailure: { readonly code: string; readonly at: Date } | null;
}

/** What the statistics read: how many runs were counted, their unit, and the rows. */
export interface StepStatsRows {
  readonly counted: number;
  readonly costUnit: string;
  readonly rows: readonly StepStatsRow[];
}

/**
 * The statistics by step of a workflow (plan 42, B-07): one query over its last finished native runs
 * — never one in course, never an imported one (S-47) —, by step, of every agent and of each.
 */
export interface WorkflowStepStatsSource {
  of(workflowId: string, query: StepStatsQuery): Promise<StepStatsRows>;
}

export const WORKFLOW_STEP_STATS = Symbol('WorkflowStepStatsSource');
