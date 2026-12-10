import { gzipSync } from 'node:zlib';

import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import type { WorkflowRun } from '@remote-claude/contracts';

import type {
  ImportedRunDraft,
  ImportSaved,
  RunImportStore,
  RunItemRecord,
  RunStepRecord,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import {
  decisions,
  workflowRemediations,
  workflowRunDecisions,
  workflowRunLogs,
  workflowRunItems,
  workflowRunSteps,
  workflowRuns,
  workflowVersions,
} from '@infra/database/schema';
import { describedBy, runLogged } from '../query-logging';
import { isUniqueViolation, itemRow, stepRow, toHead } from './run-rows';
import { versionRow } from './drizzle-workflow.repository';
import type { Transaction } from './run-rows';

function instantOr(value: string | null, fallback: Date | null): Date | null {
  return value === null ? fallback : new Date(value);
}

/** One entry of the record as the engine keeps it — what its row is written from. */
function recordStepOf(step: WorkflowRun['steps'][number]): RunStepRecord {
  return {
    seq: step.seq,
    step: step.step,
    action: step.action,
    item: step.item === null ? null : { ...step.item },
    visit: step.visit,
    attempt: step.attempt,
    status: step.status,
    startedAt: instantOr(step.startedAt, null),
    finishedAt: instantOr(step.finishedAt, null),
    cost: step.cost,
    session: step.session === null ? null : { ...step.session },
    prompt: step.prompt,
    output: step.output,
    error: step.error as RunStepRecord['error'],
    guidance: step.guidance,
    waitingFor: step.waitingFor as RunStepRecord['waitingFor'],
  };
}

/** One batch of the record as the engine keeps it (plan 34) — what its row is written from. */
function recordItemOf(item: NonNullable<WorkflowRun['items']>[number]): RunItemRecord {
  const { startedAt, finishedAt, handoff, verification, commit, ...rest } = item;
  return {
    ...rest,
    // A package keeps the label, not the value of the list: the value of an imported batch is it.
    value: item.label,
    startedAt: instantOr(startedAt, null),
    finishedAt: instantOr(finishedAt, null),
    handoff: handoff as unknown as RunItemRecord['handoff'],
    verification: verification as unknown as RunItemRecord['verification'],
    commit: commit as unknown as RunItemRecord['commit'],
  };
}

/**
 * Where imported runs are written, in PostgreSQL (plan 33, B-15). One package is **one** transaction
 * (S-89): the version — one of the user's with the same hash, reused (S-86), or a loose one, with no
 * workflow, written once per user and hash even by two imports at once (S-87, S-94) —, the run in
 * the state it had, with `origin = 'imported'` and where it came from, its timeline, its decisions in
 * the box's table and its remediations with `origin = 'imported'` (D-14), and its logs compressed.
 * The unique `(user_id, origin_run_id, content_hash)` makes the same package twice — even at the same
 * instant — one run, and the other `already` (S-90, S-93).
 */
@Injectable()
export class DrizzleRunImportStore implements RunImportStore {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async importsOf(
    userId: string,
    originRunId: string,
  ): Promise<readonly { readonly runId: string; readonly contentHash: string }[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflowRun.import.find',
      this.context.db
        .select({ runId: workflowRuns.id, contentHash: workflowRuns.contentHash })
        .from(workflowRuns)
        .where(
          and(
            eq(workflowRuns.userId, userId),
            eq(workflowRuns.origin, 'imported'),
            eq(workflowRuns.originRunId, originRunId),
          ),
        )
        .orderBy(workflowRuns.importedAt),
    );
    // An imported run always has its hash (the CHECK of migration 0047).
    return rows.map((row) => ({ runId: row.runId, contentHash: String(row.contentHash) }));
  }

  async save(draft: ImportedRunDraft): Promise<ImportSaved> {
    try {
      const run = await this.context.db.transaction(async (tx) => {
        const version = await this.versionOf(tx, draft);
        const [row] = await runLogged(
          this.context.logger,
          'workflowRun.import.run',
          tx.insert(workflowRuns).values(this.runRow(draft, version)).returning(),
        );
        await this.parts(tx, draft);
        return toHead(row as NonNullable<typeof row>);
      });
      return { kind: 'created', run };
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      // Every other key of the transaction is new — the run's, its decisions' — or ignored (the
      // loose version): a broken one is the same package, written by another import first.
      const same = (await this.importsOf(draft.userId, draft.record.id)).find(
        (existing) => existing.contentHash === draft.contentHash,
      ) as { readonly runId: string };
      return { kind: 'already', runId: same.runId };
    }
  }

  /** One of the user's versions with the hash of the one that ran, or a loose one written for it. */
  private async versionOf(
    tx: Transaction,
    draft: ImportedRunDraft,
  ): Promise<{ readonly id: string; readonly workflowId: string | null }> {
    const found = await this.versionByHash(tx, draft);
    if (found !== null) {
      return found;
    }
    const { version } = draft;
    await runLogged(
      this.context.logger,
      'workflowRun.import.looseVersion',
      tx
        .insert(workflowVersions)
        .values(versionRow(null, 1, version))
        .onConflictDoNothing(),
    );
    return (await this.versionByHash(tx, draft)) as { id: string; workflowId: string | null };
  }

  /** A version of [draft]'s user with its hash — of a workflow of theirs first, else a loose one. */
  private async versionByHash(
    tx: Transaction,
    draft: ImportedRunDraft,
  ): Promise<{ readonly id: string; readonly workflowId: string | null } | null> {
    const result = await runLogged(
      this.context.logger,
      'workflowRun.import.versionByHash',
      describedBy(
        tx.execute<{ id: string; workflow_id: string | null }>(sql`
          SELECT v.id, v.workflow_id FROM workflow_versions v
          LEFT JOIN workflows w ON w.id = v.workflow_id
          WHERE v.content_hash = ${draft.version.contentHash}
            AND ((w.user_id = ${draft.userId} AND w.deleted_at IS NULL)
              OR (v.workflow_id IS NULL AND v.created_by = ${draft.userId}))
          ORDER BY (v.workflow_id IS NULL), v.created_at DESC
          LIMIT 1`),
      ),
    );
    const row = result.rows[0];
    return row === undefined ? null : { id: row.id, workflowId: row.workflow_id };
  }

  private runRow(
    draft: ImportedRunDraft,
    version: { readonly id: string; readonly workflowId: string | null },
  ): typeof workflowRuns.$inferInsert {
    const { record } = draft;
    return {
      id: draft.id,
      userId: draft.userId,
      workflowId: version.workflowId,
      versionId: version.id,
      version: record.workflow.version,
      workflowName: record.workflow.name,
      origin: 'imported',
      trigger: { ...record.trigger },
      inputs: { ...record.inputs },
      status: record.status,
      position: record.position === null ? null : { ...record.position },
      depth: record.depth,
      parentRunId: record.parentRunId,
      limits: { ...record.limits },
      costAmount: record.cost.amount,
      costUnit: record.cost.unit,
      sessions: record.sessions,
      summary: record.summary,
      locale: null,
      createdAt: instantOr(record.trigger.at, draft.importedAt) as Date,
      startedAt: instantOr(record.startedAt, null),
      finishedAt: instantOr(record.finishedAt, null),
      originRunId: record.id,
      contentHash: draft.contentHash,
      importedAt: draft.importedAt,
      importedBy: draft.userId,
      importedFileName: draft.fileName,
    };
  }

  /** The timeline, the remediations, the decisions and the logs of [draft]. */
  private async parts(tx: Transaction, draft: ImportedRunDraft): Promise<void> {
    const { record, id: runId } = draft;
    const steps = record.steps.map((step) => stepRow(runId, recordStepOf(step)));
    if (steps.length > 0) {
      await runLogged(
        this.context.logger,
        'workflowRun.import.steps',
        tx.insert(workflowRunSteps).values(steps),
      );
    }
    // The batches of a run of plan 34 — absent on a record without (S-06).
    const items = (record.items ?? []).map((item) => itemRow(runId, recordItemOf(item)));
    if (items.length > 0) {
      await runLogged(
        this.context.logger,
        'workflowRun.import.items',
        tx.insert(workflowRunItems).values(items),
      );
    }
    const remediations = record.remediations.map((remediation, index) => ({
      ...remediation,
      id: draft.remediationIds[index] as string,
      runId,
      at: new Date(remediation.at),
      origin: 'imported',
    }));
    if (remediations.length > 0) {
      await runLogged(
        this.context.logger,
        'workflowRun.import.remediations',
        tx.insert(workflowRemediations).values(remediations),
      );
    }
    await this.decisions(tx, draft);
    for (const [name, log] of draft.logs) {
      await runLogged(
        this.context.logger,
        'workflowRun.import.log',
        tx.insert(workflowRunLogs).values({
          runId,
          name,
          content: gzipSync(log.bytes),
          originalSize: log.size,
          truncated: log.truncated,
        }),
      );
    }
  }

  /**
   * The decisions of [draft] in the box's table, `origin = 'imported'` — the box, its reminders, its
   * deadline and its push never read them (D-14, D-32) — and the links of the run to them. One open
   * at the origin stays open: "open at the origin".
   */
  private async decisions(tx: Transaction, draft: ImportedRunDraft): Promise<void> {
    const { record, id: runId } = draft;
    for (const [index, decision] of record.decisions.entries()) {
      const id = draft.decisionIds[index] as string;
      const closedAt = decision.status === 'open' ? null : instantOr(decision.at, draft.importedAt);
      await runLogged(
        this.context.logger,
        'workflowRun.import.decision',
        tx.insert(decisions).values({
          id,
          userId: draft.userId,
          idempotencyKey: `import:${runId}:${String(index)}`,
          source: 'workflow',
          sourceRef: { runId, step: decision.step, seq: decision.seq, imported: true },
          title: decision.title,
          context: null,
          questions: [],
          evidence: [],
          status: decision.status,
          answer: (decision.answers ?? []).map((answer) => ({ ...answer })),
          answeredBy: decision.by,
          answeredFrom: decision.from,
          answeredAt: instantOr(decision.at, null),
          closedAt,
          createdAt: draft.importedAt,
          origin: 'imported',
        }),
      );
      await runLogged(
        this.context.logger,
        'workflowRun.import.decisionLink',
        tx.insert(workflowRunDecisions).values({
          decisionId: id,
          runId,
          stepSeq: decision.seq,
          step: decision.step,
          itemIndex: null,
        }),
      );
    }
  }
}
