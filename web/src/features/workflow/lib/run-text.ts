import type { TFunction } from 'i18next';
import type { WorkflowRunCost, WorkflowRunDecision } from '@remote-claude/contracts';

/**
 * The title of a decision a run opened, in the person's words: the key the engine wrote, translated —
 * or the title itself, the one a workflow wrote or a key this build does not know (plan 34, D-41).
 */
export function decisionTitle(
  t: TFunction,
  decision: Pick<WorkflowRunDecision, 'title' | 'titleKey' | 'titleParams'>,
): string {
  const key = decision.titleKey ?? null;
  return key === null
    ? decision.title
    : t(key, { ...(decision.titleParams ?? {}), defaultValue: decision.title });
}

/** What a run spent, against its budget when it has one — only an engine that reports cost has. */
export function spentText(t: TFunction, cost: WorkflowRunCost): string {
  return cost.budget === null
    ? t('workflow.panel.spentOnly', { amount: cost.amount, unit: cost.unit })
    : t('workflow.panel.spentOf', { amount: cost.amount, budget: cost.budget, unit: cost.unit });
}
