import type {
  WorkflowStepNumbers,
  WorkflowStepStat,
  WorkflowStepStatsPayload,
} from '@remote-claude/contracts';

import type { FailureBand } from '@/features/workflow-flow';

/** The agent a step would run with today — engine, model, effort —, `null` for a step with no session. */
export interface StepAgentKey {
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
}

/** What a run is likely to cost (plan 42, D-07): a range, never a promise (R-05). */
export interface CostEstimate {
  readonly min: number;
  readonly max: number;
  readonly unit: string;
  /** How many runs the history counted. */
  readonly runs: number;
  /** The steps of the way with no history — for the agent they would run with (D-16). */
  readonly missing: number;
  /** The steps of the way the range counts. */
  readonly counted: number;
}

/** The numbers of a step for [agent]: every run's for a step with no session, else that agent's. */
function numbersFor(
  stat: WorkflowStepStat | undefined,
  agent: StepAgentKey | null,
): WorkflowStepNumbers | null {
  if (stat === undefined) {
    return null;
  }
  if (agent === null) {
    return stat.numbers;
  }
  const same = stat.agents.find(
    (each) =>
      each.engine === agent.engine && each.model === agent.model && each.effort === agent.effort,
  );
  return same?.numbers ?? null;
}

/** A money string as a number — `null` when it is none. */
function amount(text: string | null): number | null {
  return text === null ? null : Number(text);
}

/**
 * The cost of a run along [path] — the steps of a test, a step as many times as it is gone through
 * (S-106) — by the history [stats] (plan 42, B-17, D-07): each step from the mean less its deviation
 * to its 90th percentile, only from the runs of the agent it would use today (D-16, S-136); a step
 * with none counted apart (S-104). `null` with no run in the history: there is nothing to estimate
 * by (S-105).
 */
export function estimateCost(
  path: readonly string[],
  stats: WorkflowStepStatsPayload,
  agentOf: (step: string) => StepAgentKey | null,
): CostEstimate | null {
  if (stats.runs === 0) {
    return null;
  }
  const byStep = new Map(stats.steps.map((stat) => [stat.step, stat]));
  let min = 0;
  let max = 0;
  let missing = 0;
  for (const step of path) {
    const numbers = numbersFor(byStep.get(step), agentOf(step));
    const mean = amount(numbers?.avgCost ?? null);
    if (numbers === null || mean === null) {
      missing += 1;
      continue;
    }
    min += Math.max(0, mean - (amount(numbers.costStdDev) ?? 0));
    max += amount(numbers.p90Cost) ?? mean;
  }
  return {
    min,
    max: Math.max(min, max),
    unit: stats.costUnit,
    runs: stats.runs,
    missing,
    counted: path.length - missing,
  };
}

/** The share of runs of a step that failed, from 0 to 1 — `null` with none run. */
export function failureRate(numbers: WorkflowStepNumbers): number | null {
  return numbers.runs === 0 ? null : numbers.failures / numbers.runs;
}

/** The three bands of "where it fails most" (plan 42, B-16, S-100): up to 10 %, up to 30 %, above. */
export function failureBand(rate: number | null): FailureBand {
  if (rate === null) {
    return 'none';
  }
  if (rate <= 0.1) {
    return 'low';
  }
  return rate <= 0.3 ? 'medium' : 'high';
}
