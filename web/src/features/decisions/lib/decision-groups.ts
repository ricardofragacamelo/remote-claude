import type { Decision } from '../types/decision';

/** The groups of the box, in its order (D-15, D-25). */
export const DECISION_GROUPS = ['run', 'session', 'item', 'other'] as const;

export type DecisionGroup = (typeof DECISION_GROUPS)[number];

/** The group a decision falls in. */
export function groupOf(decision: Decision): DecisionGroup {
  return decision.blocks ?? 'other';
}

/**
 * The box in its groups, keeping the server's order inside each — the order is the server's, never
 * computed twice (D-15). An empty group is left out.
 */
export function grouped(
  items: readonly Decision[],
): readonly { readonly group: DecisionGroup; readonly items: readonly Decision[] }[] {
  return DECISION_GROUPS.map((group) => ({
    group,
    items: items.filter((decision) => groupOf(decision) === group),
  })).filter((entry) => entry.items.length > 0);
}
