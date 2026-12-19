import type { SessionAgent } from '@domain/workflow';
import { asc, eq } from 'drizzle-orm';

import type {
  RunDecisionLink,
  RunGitState,
  RunItemRecord,
  RunRemediationRecord,
  RunImportOrigin,
  RunStepRecord,
  StoredRun,
  StoredRunHead,
} from '@application/workflow';
import type {
  Handoff,
  ItemLabelOrigin,
  ItemStatus,
  RunStatus,
  StepStatus,
  WaitKind,
} from '@domain/workflow';
import type { Database } from '@infra/database/connection';
import {
  workflowRemediations,
  workflowRunDecisions,
  workflowRunItems,
  workflowRunSteps,
  workflowRuns,
  workflowWaits,
} from '@infra/database/schema';
import type { Logger } from '@shared/logging/logger';
import { runLogged } from '../query-logging';

/**
 * The rows of a run and what they read as (plan 32, B-13) — shared by the repository of the engine and
 * the snapshots of an export (plan 33, B-05), so both read a run the same way.
 */

export type RunRow = typeof workflowRuns.$inferSelect;
type StepRow = typeof workflowRunSteps.$inferSelect;
type ItemRow = typeof workflowRunItems.$inferSelect;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Reader = Database | Transaction;

/** Where an imported run came from — its columns, all set on such a run (migration 0047). */
function importOriginOf(row: RunRow): RunImportOrigin {
  return {
    originRunId: String(row.originRunId),
    importedAt: row.importedAt as Date,
    importedBy: String(row.importedBy),
    fileName: row.importedFileName,
  };
}

export function toHead(row: RunRow): StoredRunHead {
  return {
    id: row.id,
    userId: row.userId,
    workflowId: row.workflowId,
    versionId: row.versionId,
    version: row.version,
    workflowName: row.workflowName,
    origin: row.origin as StoredRunHead['origin'],
    trigger: row.trigger,
    inputs: row.inputs,
    status: row.status as RunStatus,
    position: row.position,
    depth: row.depth,
    parentRunId: row.parentRunId,
    limits: row.limits,
    costAmount: row.costAmount,
    costUnit: row.costUnit,
    sessions: row.sessions,
    summary: row.summary,
    nextGuidance: row.nextGuidance,
    workFolder: row.workFolder,
    git: row.git === null ? null : (row.git as unknown as RunGitState),
    locale: row.locale,
    createdAt: row.createdAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    rowVersion: row.rowVersion,
    // The CHECK of migration 0047: an imported run has all four, a native one none.
    imported: row.origin === 'imported' ? importOriginOf(row) : null,
  };
}

export function toStep(row: StepRow): RunStepRecord {
  return {
    seq: row.seq,
    step: row.step,
    action: row.action,
    item: row.itemIndex === null ? null : { index: row.itemIndex, value: row.itemValue ?? '' },
    visit: row.visit,
    attempt: row.attempt,
    status: row.status as StepStatus,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    cost: row.costAmount,
    session:
      row.sessionId === null
        ? null
        : {
            id: row.sessionId,
            conversation: row.conversation as { engine: string; id: string } | null,
            title: row.sessionTitle,
            workspace: row.sessionWorkspace,
            agent: agentOf(row.agent),
          },
    prompt: row.prompt,
    output: row.output,
    error: row.error,
    guidance: row.guidance,
    waitingFor: row.waitingFor as WaitKind | null,
  };
}

export function toItem(row: ItemRow): RunItemRecord {
  return {
    loop: row.loop,
    loopSeq: row.loopSeq,
    index: row.index,
    label: row.label,
    labelOrigin: row.labelOrigin as ItemLabelOrigin,
    value: row.value ?? null,
    status: row.status as ItemStatus,
    attempts: row.attempts,
    visits: row.visits,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    handoff: row.handoff as Handoff | null,
    verification: row.verification,
    commit: row.commit,
  };
}

/** The row of [item] of [runId] — what a transition upserts. */
export function itemRow(runId: string, item: RunItemRecord) {
  return {
    runId,
    loopSeq: item.loopSeq,
    index: item.index,
    loop: item.loop,
    label: item.label,
    labelOrigin: item.labelOrigin,
    value: item.value ?? null,
    status: item.status,
    attempts: item.attempts,
    visits: item.visits,
    startedAt: item.startedAt,
    finishedAt: item.finishedAt,
    handoff: item.handoff === null ? null : { ...item.handoff },
    verification: item.verification === null ? null : { ...item.verification },
    commit: item.commit === null ? null : { ...item.commit },
  };
}

/** The whole run of [row]: its timeline in order, what was applied, what it opened, what it waits for. */
export async function assembleRun(logger: Logger, reader: Reader, row: RunRow): Promise<StoredRun> {
  const [steps, items, remediations, decisions, [wait]] = await Promise.all([
    runLogged(
      logger,
      'workflowRun.steps',
      reader
        .select()
        .from(workflowRunSteps)
        .where(eq(workflowRunSteps.runId, row.id))
        .orderBy(asc(workflowRunSteps.seq)),
    ),
    runLogged(
      logger,
      'workflowRun.items',
      reader
        .select()
        .from(workflowRunItems)
        .where(eq(workflowRunItems.runId, row.id))
        .orderBy(asc(workflowRunItems.loopSeq), asc(workflowRunItems.index)),
    ),
    runLogged(
      logger,
      'workflowRun.remediations',
      reader
        .select()
        .from(workflowRemediations)
        .where(eq(workflowRemediations.runId, row.id))
        .orderBy(asc(workflowRemediations.at), asc(workflowRemediations.id)),
    ),
    runLogged(
      logger,
      'workflowRun.decisions',
      reader
        .select()
        .from(workflowRunDecisions)
        .where(eq(workflowRunDecisions.runId, row.id))
        .orderBy(asc(workflowRunDecisions.stepSeq)),
    ),
    runLogged(
      logger,
      'workflowRun.wait',
      reader.select().from(workflowWaits).where(eq(workflowWaits.runId, row.id)),
    ),
  ]);
  return {
    ...toHead(row),
    steps: steps.map(toStep),
    items: items.map(toItem),
    remediations: remediations.map((remediation): RunRemediationRecord => ({
      id: remediation.id,
      errorSeq: remediation.errorSeq,
      action: remediation.action,
      text: remediation.text,
      by: remediation.by,
      from: remediation.from,
      at: remediation.at,
      outcome: remediation.outcome as RunRemediationRecord['outcome'],
    })),
    decisions: decisions.map((decision): RunDecisionLink => ({
      decisionId: decision.decisionId,
      stepSeq: decision.stepSeq,
      step: decision.step,
      itemIndex: decision.itemIndex,
    })),
    wait:
      wait === undefined
        ? null
        : { kind: wait.kind as WaitKind, reference: wait.reference, until: wait.until },
  };
}

/** The code PostgreSQL answers a broken unique constraint with. */
const UNIQUE_VIOLATION = '23505';

/** The index a unique violation broke, or `null` when [error] is none. */
export function violatedIndex(error: unknown): string | null {
  for (const candidate of [error, (error as { cause?: unknown } | null)?.cause]) {
    const found = candidate as { code?: unknown; constraint?: unknown } | null | undefined;
    if (found?.code === UNIQUE_VIOLATION) {
      return typeof found.constraint === 'string' ? found.constraint : '';
    }
  }
  return null;
}

export function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return (
    (error as { code?: unknown } | null)?.code === UNIQUE_VIOLATION ||
    cause?.code === UNIQUE_VIOLATION
  );
}

/** The agent a step's session opened with, as the column keeps it — `null` before plan 42. */
function agentOf(value: Readonly<Record<string, unknown>> | null): SessionAgent | null {
  if (value === null) {
    return null;
  }
  const text = (key: string): string | null =>
    typeof value[key] === 'string' ? (value[key] as string) : null;
  return { engine: text('engine'), model: text('model'), effort: text('effort') };
}

/** The session of a step, as its columns. */
function sessionColumns(step: RunStepRecord) {
  const session = step.session;
  if (session === null) {
    return {
      sessionId: null,
      conversation: null,
      sessionTitle: null,
      sessionWorkspace: null,
      agent: null,
    };
  }
  return {
    sessionId: session.id,
    conversation: session.conversation === null ? null : { ...session.conversation },
    sessionTitle: session.title,
    sessionWorkspace: session.workspace ?? null,
    agent: session.agent === undefined || session.agent === null ? null : { ...session.agent },
  };
}

/** One entry of the timeline as its row. */
export function stepRow(runId: string, step: RunStepRecord) {
  return {
    runId,
    seq: step.seq,
    step: step.step,
    action: step.action,
    itemIndex: step.item?.index ?? null,
    itemValue: step.item?.value ?? null,
    visit: step.visit,
    attempt: step.attempt,
    status: step.status,
    startedAt: step.startedAt,
    finishedAt: step.finishedAt,
    costAmount: step.cost,
    ...sessionColumns(step),
    prompt: step.prompt,
    output: step.output === null ? null : { ...step.output },
    error: step.error === null ? null : { ...step.error },
    guidance: step.guidance,
    waitingFor: step.waitingFor,
  };
}
