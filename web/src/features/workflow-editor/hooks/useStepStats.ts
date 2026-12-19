import { useQuery } from '@tanstack/react-query';
import type { WorkflowStepStatsPayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { estimateCost } from '../lib/cost-estimate';
import type { CostEstimate, StepAgentKey } from '../lib/cost-estimate';
import { sessionAgentLines } from '../lib/session-agents';
import type { AgentDirectory } from '../lib/session-agents';
import { dryRunWorkflow, fetchStepStats } from '../services/workflow-editor.service';
import type { StepStatsAsk } from '../services/workflow-editor.service';

/** The last runs the statistics and the estimate count (D-06). */
export const STATS_RUNS = 20;

/** Every run of every version and trigger — what the estimate reads (D-07). */
const EVERY: StepStatsAsk = { runs: STATS_RUNS, version: 'all', trigger: 'all' };

/** The statistics by step of the last runs of [workflowId] (plan 42, B-16) — read when [enabled]. */
export function useStepStats(workflowId: string, ask: StepStatsAsk = EVERY, enabled = true) {
  return useQuery<WorkflowStepStatsPayload, AppError>({
    queryKey: ['workflowEditor', 'stepStats', workflowId, ask.runs, ask.version, ask.trigger],
    queryFn: () => fetchStepStats(workflowId, ask),
    enabled,
  });
}

/** What the estimate is: still read, none to make — no run in the history (S-105) —, or the range. */
export type EstimateState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'none' }
  | { readonly kind: 'range'; readonly estimate: CostEstimate };

/** The agent each session step of [text] would run with today, the defaults resolved (D-16). */
function agentsOf(text: string, directory: AgentDirectory): (step: string) => StepAgentKey | null {
  const lines = new Map(
    sessionAgentLines(text, directory)
      .filter((line) => line.role === 'session')
      .map((line) => [line.name, line] as const),
  );
  return (step) => {
    const line = lines.get(step);
    return line === undefined
      ? null
      : { engine: line.engine, model: line.model, effort: line.effort };
  };
}

/**
 * The estimate of a run along [path] (plan 42, B-17, D-07): the range of the history, each step by
 * the agent it would use today (D-16). `path` `null` is still read.
 */
export function useEstimate(
  workflowId: string,
  text: string,
  path: readonly string[] | null,
  directory: AgentDirectory,
): EstimateState {
  const stats = useStepStats(workflowId);
  if (stats.data === undefined || path === null) {
    return { kind: 'reading' };
  }
  const estimate = estimateCost(path, stats.data, agentsOf(text, directory));
  return estimate === null ? { kind: 'none' } : { kind: 'range', estimate };
}

/** The way a run with [inputs] would take, by a test that always takes the first branch (D-07). */
export function useEstimatedPath(
  workflowId: string,
  text: string,
  inputs: Readonly<Record<string, unknown>>,
): readonly string[] | null {
  const path = useQuery({
    queryKey: ['workflowEditor', 'estimatePath', workflowId, text, JSON.stringify(inputs)],
    queryFn: () =>
      dryRunWorkflow(workflowId, {
        yaml: text,
        version: null,
        inputs,
        choices: [],
        firstBranch: true,
        from: null,
        failures: [],
      }),
    retry: false,
  });
  return path.data?.path.map((step) => step.step) ?? (path.isError ? [] : null);
}
