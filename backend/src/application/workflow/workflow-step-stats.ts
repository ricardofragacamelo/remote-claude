import type { WorkflowDefinitions } from './workflow-definitions.use-cases';
import type {
  StepNumbers,
  StepStatsRow,
  WorkflowStepStatsSource,
} from './ports/workflow-step-stats.port';

/** The numbers of a step with one agent. */
export interface AgentStat extends StepNumbers {
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
}

/** What the history says of one step (D-06): of every run counted, and split by agent (D-16). */
export interface StepStat extends StepNumbers {
  readonly step: string;
  readonly lastFailure: { readonly code: string; readonly at: Date } | null;
  readonly agents: readonly AgentStat[];
}

/** The statistics of a workflow: how many runs were counted, their unit, by step. */
export interface StepStats {
  readonly runs: number;
  readonly costUnit: string;
  readonly steps: readonly StepStat[];
}

/** What a person asks the statistics for (D-06, D-17). */
export interface StepStatsAsk {
  readonly runs: number;
  readonly version: 'all' | 'active';
  /** A trigger's `on`, or `all`. */
  readonly trigger: string;
}

function numbers(row: StepNumbers): StepNumbers {
  return {
    runs: row.runs,
    failures: row.failures,
    avgDurationMs: row.avgDurationMs,
    p90DurationMs: row.p90DurationMs,
    avgCost: row.avgCost,
    costStdDev: row.costStdDev,
    p90Cost: row.p90Cost,
  };
}

/** The rows of the source as one stat per step, each with its agents, in the order they came. */
function statsOf(rows: readonly StepStatsRow[]): StepStat[] {
  const steps = new Map<string, { whole: StepStatsRow | null; agents: AgentStat[] }>();
  for (const row of rows) {
    const entry = steps.get(row.step) ?? { whole: null, agents: [] };
    if (row.agent === null) {
      entry.whole = row;
    } else {
      entry.agents.push({ ...row.agent, ...numbers(row) });
    }
    steps.set(row.step, entry);
  }
  return [...steps.entries()].flatMap(([step, { whole, agents }]) =>
    whole === null ? [] : [{ step, ...numbers(whole), lastFailure: whole.lastFailure, agents }],
  );
}

/**
 * The statistics by step of a workflow of the person's (plan 42, B-07, D-06): the last finished runs,
 * of every version or of the active one, of any trigger or of one (D-17), by step, with the split by
 * the agent each run of it opened with (D-16). A workflow with no run — or no active version, when
 * only the active one is asked — has none: `200` with an empty list (S-48).
 *
 * @throws {WorkflowNotFoundError} not the person's (S-49)
 */
export class WorkflowStepStats {
  constructor(
    private readonly definitions: WorkflowDefinitions,
    private readonly source: WorkflowStepStatsSource,
  ) {}

  async of(workflowId: string, userId: string, ask: StepStatsAsk): Promise<StepStats> {
    const workflow = await this.definitions.read(workflowId, userId);
    const active = workflow.active?.version ?? null;
    if (ask.version === 'active' && active === null) {
      return { runs: 0, costUnit: 'usd', steps: [] };
    }
    const read = await this.source.of(workflowId, {
      runs: ask.runs,
      version: ask.version === 'active' ? active : null,
      trigger: ask.trigger === 'all' ? null : ask.trigger,
    });
    return { runs: read.counted, costUnit: read.costUnit, steps: statsOf(read.rows) };
  }
}
