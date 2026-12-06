import type { QueryClient } from '@tanstack/react-query';

import { decisionKeys } from '../lib/decision-keys';
import { DECISION_GROUPS, groupOf } from '../lib/decision-groups';
import type { DecisionChange } from '../services/decision-follow.service';
import type { Decision, DecisionBox, RecentDecisions } from '../types/decision';

/**
 * A change of the box, applied to what the screen already has — without reading it again (B-12):
 * a decision that stops waiting leaves the list; one that starts waiting goes at the end of its
 * group, where the server's order puts a newer one (D-15); one that stopped waiting goes to the top of
 * the recent ones; the decision itself is what it says now.
 */
export function applyChange(client: QueryClient, change: DecisionChange, decision: Decision): void {
  client.setQueryData<DecisionBox>(decisionKeys.open(), (box) => {
    if (box === undefined) {
      return box;
    }
    const rest = box.items.filter((item) => item.id !== decision.id);
    const items = change === 'opened' ? placed(rest, decision) : rest;

    return { items, open: items.length };
  });
  client.setQueryData<Decision>(decisionKeys.one(decision.id), decision);
  if (change !== 'opened') {
    client.setQueryData<RecentDecisions>(decisionKeys.recent(), (recent) =>
      recent === undefined
        ? recent
        : {
            ...recent,
            items: [decision, ...recent.items.filter((item) => item.id !== decision.id)],
          },
    );
  }
}

/** The decision at the end of its group. */
function placed(items: readonly Decision[], decision: Decision): readonly Decision[] {
  const rank = DECISION_GROUPS.indexOf(groupOf(decision));
  const after = items.findIndex((item) => DECISION_GROUPS.indexOf(groupOf(item)) > rank);

  return after === -1
    ? [...items, decision]
    : [...items.slice(0, after), decision, ...items.slice(after)];
}

/** Everything the screens read of the box, read again — a frame lost, the socket back (S-69). */
export function reloadBox(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: decisionKeys.all });
}
