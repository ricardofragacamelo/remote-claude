import type { WorkflowRunPosition, WorkflowRunSummary } from '@remote-claude/contracts';

import { holdOf, positionIn } from '@application/workflow';
import type { StoredRunHead } from '@application/workflow';

/** The position of a run as the contract says it — `null` once it ended. */
function positionPayload(run: StoredRunHead): WorkflowRunPosition | null {
  const position = positionIn(run);
  if (position === null) {
    return null;
  }
  const since = run.position?.['since'];
  const hold = holdOf(run);
  return {
    step: position.step,
    seq: position.seq,
    item: null,
    attempt: position.attempt,
    since: typeof since === 'string' ? since : (run.startedAt ?? run.createdAt).toISOString(),
    // A pause or a stop waiting for the safe point, or who paused it (B-29).
    ...(hold === null ? {} : { hold }),
  };
}

/** How long a run took, or has taken so far — `null` before it started. */
function durationOf(run: StoredRunHead, now: Date): number | null {
  if (run.startedAt === null) {
    return null;
  }
  return Math.max(0, (run.finishedAt ?? now).getTime() - run.startedAt.getTime());
}

/** The cost ceiling of a run, as text — `null` when it has none. */
function budgetOf(run: StoredRunHead): string | null {
  const budget = run.limits['maxCostUsd'];
  return typeof budget === 'string' || typeof budget === 'number' ? String(budget) : null;
}

/** The head of a run, as a list and a control answer it (plan 32, B-23). */
export function toRunSummary(run: StoredRunHead, now: Date): WorkflowRunSummary {
  return {
    id: run.id,
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    version: run.version,
    status: run.status,
    trigger: String(run.trigger['on'] ?? ''),
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
    cost: { amount: run.costAmount, unit: run.costUnit, budget: budgetOf(run) },
    position: positionPayload(run),
    origin: run.origin,
    sessions: run.sessions,
    durationMs: durationOf(run, now),
  };
}
