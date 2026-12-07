import type {
  DecisionAnswer,
  WorkflowRun,
  WorkflowRunDecision,
  WorkflowRunError,
  WorkflowRunLimits,
  WorkflowRunRemediation,
  WorkflowRunStep,
} from '@remote-claude/contracts';

import type {
  RunDecisionFact,
  RunRecord,
  RunRemediationRecord,
  RunStepRecord,
} from '@application/workflow';
import { runErrorOf } from '@domain/workflow';
import { toRunSummary } from './workflow-run.payload';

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
    decisions,
    remediations: run.remediations.map(toRunRemediation),
    origin: run.origin,
  };
}
