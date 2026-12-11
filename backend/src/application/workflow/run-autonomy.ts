import { decides, runErrorOf } from '@domain/workflow';
import type { RunDiagnosis, WorkflowDefinition } from '@domain/workflow';
import type { RunStepRecord, StoredRun } from './ports/workflow-run.repository';
import type { RemediationRequest, WorkflowRunRemediations } from './run-remediations';

/**
 * Where a remediation the profile applied says it came from — never a device, so the record and the
 * trail keep it apart from a person's (plan 34, B-22).
 */
export const PROFILE_FROM = 'profile';

/** The batch of the entry at [seq], when the entry is in one. */
function batchOf(run: StoredRun, seq: number | null): number | null {
  return run.steps.find((entry) => entry.seq === seq)?.item?.index ?? null;
}

/**
 * What a run's profile decides without a person (plan 34, B-22; proposal §9.7): `autonomous` tries
 * once more with the guidance of a diagnosis it trusts (S-133), and goes on by itself once after a
 * restart (S-135). Every other line waits for the person — a tool outside the rules and the budget
 * always (S-136).
 */
export class RunAutonomy {
  constructor(private readonly remediations: WorkflowRunRemediations) {}

  /**
   * The retry an escalated error gets from the profile: `autonomous`, a diagnosis of `high`
   * confidence suggesting `retryWithGuidance`, once per batch — or `null`, and the person decides.
   */
  remedyOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
  ): RemediationRequest | null {
    const guidance = trustedRetry(entry);
    if (decides(definition.autonomy, 'verification') !== 'fixAndRetry' || guidance === null) {
      return null;
    }
    const batch = entry.item?.index ?? null;
    const tried = run.remediations.some(
      (done) =>
        done.from === PROFILE_FROM &&
        done.action === 'retryWithGuidance' &&
        batchOf(run, done.errorSeq) === batch,
    );
    return tried ? null : this.request(run, entry, 'retryWithGuidance', guidance);
  }

  /**
   * The resumption an interrupted run gets from the profile after a restart: `autonomous`, once a
   * run — the second restart waits for the person.
   */
  restartOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
  ): RemediationRequest | null {
    const error = runErrorOf(entry.error);
    if (decides(definition.autonomy, 'restart') !== 'once' || error?.open !== true) {
      return null;
    }
    const resumed = run.remediations.some(
      (done) => done.from === PROFILE_FROM && runErrorKindAt(run, done.errorSeq) === 'interrupted',
    );
    const action = error.remediations.includes('resumeConversation')
      ? 'resumeConversation'
      : 'retry';
    return resumed || !error.remediations.includes(action)
      ? null
      : this.request(run, entry, action, null);
  }

  /** Applies [request] — after the work in course of the run, never inside it. */
  async apply(request: RemediationRequest): Promise<void> {
    await this.remediations.apply(request);
  }

  private request(
    run: StoredRun,
    entry: RunStepRecord,
    action: string,
    text: string | null,
  ): RemediationRequest {
    return {
      runId: run.id,
      userId: run.userId,
      error: entry.seq,
      action,
      text,
      from: PROFILE_FROM,
    };
  }
}

/**
 * The guidance of an open error whose diagnosis is trusted to retry — `high` confidence, suggesting
 * `retryWithGuidance` (S-133); `null` for any other (S-134).
 */
function trustedRetry(entry: RunStepRecord): string | null {
  const error = runErrorOf(entry.error);
  const diagnosis = (error?.diagnosis ?? null) as RunDiagnosis | null;
  return error?.open === true &&
    diagnosis?.confidence === 'high' &&
    diagnosis.suggestedRemediation === 'retryWithGuidance'
    ? diagnosis.guidance
    : null;
}

/** The kind of the error at [seq]. */
function runErrorKindAt(run: StoredRun, seq: number | null): string | null {
  return runErrorOf(run.steps.find((entry) => entry.seq === seq)?.error ?? null)?.kind ?? null;
}
