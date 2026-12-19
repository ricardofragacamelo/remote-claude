import type { WorkflowStepStat, WorkflowStepStatsPayload } from '@remote-claude/contracts';

import type { TFunction } from 'i18next';

import type { FailureMark } from '@/features/workflow-flow';
import { failureBand, failureRate } from './cost-estimate';

/** What the marks need of the screen: the words, and the language of the numbers. */
export interface MarkWords {
  readonly t: TFunction;
  readonly language: string;
}

/** A duration short enough for a node. */
function durationText(ms: number | null): string {
  return ms === null ? '—' : `${(ms / 1_000).toFixed(1)} s`;
}

/** A cost short enough for a node, in the unit of the runs. */
function costText(cost: string | null, unit: string, language: string): string {
  if (cost === null) {
    return '—';
  }
  return unit === 'usd'
    ? new Intl.NumberFormat(language, {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 3,
      }).format(Number(cost))
    : `${cost} ${unit}`;
}

/** The tooltip of a step: its last failure, and — run with more than one agent — each agent's share. */
function tipOf(stat: WorkflowStepStat, words: MarkWords): string {
  const lines = [
    stat.lastFailure === null
      ? words.t('workflowEditor.failures.noFailure')
      : words.t('workflowEditor.failures.last', {
          code: stat.lastFailure.code,
          at: new Date(stat.lastFailure.at).toLocaleString(words.language),
        }),
  ];
  if (stat.agents.length > 1) {
    for (const agent of stat.agents) {
      lines.push(
        words.t('workflowEditor.failures.agent', {
          agent:
            [agent.engine, agent.model, agent.effort].filter((part) => part !== null).join(' · ') ||
            words.t('workflowEditor.failures.unknownAgent'),
          failures: agent.numbers.failures,
          runs: agent.numbers.runs,
        }),
      );
    }
  }
  return lines.join('\n');
}

/**
 * The marks of "where it fails most" (plan 42, B-16, D-06): each step of [steps] in its band of
 * failures with its share, its mean duration and its mean cost — a step with no history neutral,
 * "no data" (S-101).
 */
export function failureMarks(
  steps: readonly string[],
  stats: WorkflowStepStatsPayload,
  words: MarkWords,
): ReadonlyMap<string, FailureMark> {
  const byStep = new Map(stats.steps.map((stat) => [stat.step, stat]));
  return new Map(
    steps.map((step) => {
      const stat = byStep.get(step);
      if (stat === undefined) {
        return [
          step,
          { band: 'none', text: words.t('workflowEditor.failures.noData'), tip: '' },
        ] as const;
      }
      const rate = failureRate(stat.numbers);
      return [
        step,
        {
          band: failureBand(rate),
          text: words.t('workflowEditor.failures.numbers', {
            rate: Math.round((rate ?? 0) * 100),
            duration: durationText(stat.numbers.avgDurationMs),
            cost: costText(stat.numbers.avgCost, stats.costUnit, words.language),
          }),
          tip: tipOf(stat, words),
        },
      ] as const;
    }),
  );
}
