import type {
  DecisionAnswer,
  WorkflowRun,
  WorkflowRunDecision,
  WorkflowRunError,
  WorkflowRunItem,
  WorkflowRunLimits,
  WorkflowRunPosition,
  WorkflowRunRemediation,
  WorkflowRunStep,
  WorkflowRunSummary,
} from '@remote-claude/contracts';

import { runErrorOf } from '@domain/workflow';
import { holdOf, positionIn } from './run-scope';
import type {
  RunItemRecord,
  RunRemediationRecord,
  RunStepRecord,
  StoredRun,
  StoredRunHead,
} from './ports/workflow-run.repository';
import type { RunDecisionFact } from './ports/decision-desk.port';

/** A run as its record shows it: the run, the hash of the version that ran, its decisions. */
export interface RunRecord {
  readonly run: StoredRun;
  readonly hash: string;
  readonly decisions: readonly RunDecisionFact[];
}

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
    item: typeof run.position?.['item'] === 'number' ? run.position['item'] : null,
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

/** An error of the timeline in the shape of §11.3 — `null` for none. */
export function toRunError(raw: Readonly<Record<string, unknown>> | null): WorkflowRunError | null {
  const error = runErrorOf(raw);
  return error === null
    ? null
    : {
        kind: error.kind,
        messageKey: error.messageKey,
        params: { ...error.params },
        details: error.details,
        log: error.log,
        diagnosis: error.diagnosis === null ? null : { ...error.diagnosis },
        remediations: [...error.remediations],
        open: error.open,
      };
}

/** One entry of the timeline, as run@1 writes it. */
export function toRunStep(entry: RunStepRecord): WorkflowRunStep {
  const duration =
    entry.startedAt === null || entry.finishedAt === null
      ? null
      : Math.max(0, entry.finishedAt.getTime() - entry.startedAt.getTime());
  return {
    seq: entry.seq,
    step: entry.step,
    action: entry.action,
    item: entry.item,
    visit: entry.visit,
    attempt: entry.attempt,
    status: entry.status,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    durationMs: duration,
    cost: entry.cost,
    session: entry.session,
    prompt: entry.prompt,
    output: entry.output,
    error: toRunError(entry.error),
    guidance: entry.guidance,
    waitingFor: entry.waitingFor,
    // The note a batch session left (plan 34) — a field of its own, beside the output it came in.
    ...(typeof entry.output?.['handoff'] === 'object' && entry.output['handoff'] !== null
      ? { handoff: entry.output['handoff'] as NonNullable<WorkflowRunStep['handoff']> }
      : {}),
  };
}

/** A batch of a run, as `run@1` and `workflow.itemUpdated` carry it (plan 34, B-03). */
export function toRunItem(item: RunItemRecord): WorkflowRunItem {
  return {
    loop: item.loop,
    loopSeq: item.loopSeq,
    index: item.index,
    label: item.label,
    labelOrigin: item.labelOrigin,
    status: item.status,
    attempts: item.attempts,
    visits: item.visits,
    startedAt: item.startedAt?.toISOString() ?? null,
    finishedAt: item.finishedAt?.toISOString() ?? null,
    handoff: item.handoff === null ? null : (item.handoff as unknown as WorkflowRunItem['handoff']),
    verification:
      item.verification === null
        ? null
        : (item.verification as unknown as WorkflowRunItem['verification']),
    commit: item.commit === null ? null : (item.commit as unknown as WorkflowRunItem['commit']),
  };
}

/** A control or a remediation applied to a run. */
export function toRunRemediation(record: RunRemediationRecord): WorkflowRunRemediation {
  return {
    at: record.at.toISOString(),
    errorSeq: record.errorSeq,
    action: record.action,
    text: record.text,
    by: record.by,
    from: record.from,
    outcome: record.outcome,
  };
}

function decisionOf(
  fact: RunDecisionFact,
  link: { readonly stepSeq: number; readonly step: string },
): WorkflowRunDecision {
  return {
    id: fact.id,
    seq: link.stepSeq,
    step: link.step,
    title: fact.title,
    // The key, when the engine opened it: the screens translate it (plan 34, D-41).
    ...(fact.titleKey === null || fact.titleKey === undefined
      ? {}
      : { titleKey: fact.titleKey, titleParams: { ...(fact.titleParams ?? {}) } }),
    status: fact.status,
    answers: fact.answers === null ? null : (fact.answers as unknown as DecisionAnswer[]),
    by: fact.by,
    from: fact.from,
    at: fact.at?.toISOString() ?? null,
  };
}

/**
 * The whole record of a run, in the shape of `remote-claude/run@1` (plan 32, D-02) — what
 * `GET /workflow-runs/:id` answers, and what a client reads again after it reconnects (S-157).
 */
export function toRunRecord(record: RunRecord, now: Date): WorkflowRun {
  const { run } = record;
  const summary = toRunSummary(run, now);
  const decisions = run.decisions.flatMap((link) => {
    const fact = record.decisions.find((candidate) => candidate.id === link.decisionId);
    return fact === undefined ? [] : [decisionOf(fact, link)];
  });
  return {
    format: 'remote-claude/run@1',
    id: run.id,
    workflow: {
      id: run.workflowId,
      name: run.workflowName,
      version: run.version,
      hash: record.hash,
    },
    trigger: {
      on: String(run.trigger['on'] ?? ''),
      by: (run.trigger['by'] as string | null | undefined) ?? null,
      from: (run.trigger['from'] as string | null | undefined) ?? null,
      at: String(run.trigger['at'] ?? run.createdAt.toISOString()),
      eventId: (run.trigger['eventId'] as string | null | undefined) ?? null,
      data: { ...((run.trigger['data'] as Readonly<Record<string, unknown>> | undefined) ?? {}) },
    },
    inputs: { ...run.inputs },
    status: run.status,
    position: summary.position,
    startedAt: summary.startedAt,
    finishedAt: summary.finishedAt,
    durationMs: summary.durationMs,
    cost: summary.cost,
    sessions: run.sessions,
    depth: run.depth,
    parentRunId: run.parentRunId,
    limits: run.limits as unknown as WorkflowRunLimits,
    summary: run.summary,
    counts: {
      steps: run.steps.length,
      decisions: decisions.length,
      remediations: run.remediations.length,
      errors: run.steps.filter((entry) => entry.error !== null).length,
    },
    steps: run.steps.map(toRunStep),
    // The batches (plan 34) — absent on a run without, so a record of plan 32 reads the same (S-06).
    ...(run.items.length === 0 ? {} : { items: run.items.map(toRunItem) }),
    decisions,
    remediations: run.remediations.map(toRunRemediation),
    origin: run.origin,
    // Where an imported run came from (plan 33, D-28) — absent on one that ran here.
    ...(run.imported === undefined || run.imported === null
      ? {}
      : {
          imported: {
            originRunId: run.imported.originRunId,
            importedAt: run.imported.importedAt.toISOString(),
            importedBy: run.imported.importedBy,
            fileName: run.imported.fileName,
          },
        }),
  };
}
