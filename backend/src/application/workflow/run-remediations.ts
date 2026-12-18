import type { Clock, IdGenerator } from '@domain/shared';
import {
  closedError,
  parseDuration,
  runErrorOf,
  stepOf,
  WorkflowInputsInvalidError,
  WorkflowRemediationStaleError,
  WorkflowRunNotFoundError,
  assertControllable,
} from '@domain/workflow';
import type {
  LastRemediation,
  RunError,
  WorkflowCeilings,
  WorkflowDefinition,
} from '@domain/workflow';
import type { WorkflowTrail } from './ports/run-engine.port';
import type {
  RunRemediationRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
import type { WorkflowRunExecutor } from './run-executor';
import type { RunEscalations } from './run-escalations';
import type { WorkChange, WorkRemediations } from './run-work-remediations';
import { maxVisitsOf, nextAttemptOf, nextSeq, positionOf } from './run-scope';

/** A remediation asked for (B-23): which error — the entry of the timeline —, which verb, by whom. */
export interface RemediationRequest {
  readonly runId: string;
  readonly userId: string;
  /** The `seq` of the entry the error is on. */
  readonly error: number;
  readonly action: string;
  /** The new ceiling of a `raiseLimitAndContinue`: a number, or a duration for `timeout`. */
  readonly value?: number | string;
  readonly text?: string | null;
  /** A device — or `profile`, a remediation the run's profile applied (plan 34, B-22). */
  readonly from: 'web' | 'mobile' | 'profile';
  /** `resumeFrom` and `editAndResume` (plan 34, B-16): the step, and the batch, to go on from. */
  readonly step?: string;
  readonly item?: number;
  /** `grantRuleAndRetry`: the rule a person granted from the refusal. */
  readonly rule?: { readonly pattern: string; readonly scope: 'project' | 'always' };
  /** `editAndResume`: the newer version of the same workflow. */
  readonly version?: number;
}

/** What a remediation did: the run as it is now, and whether this call changed it. */
export interface RemediationOutcome {
  readonly run: StoredRun;
  readonly applied: boolean;
}

/** The ceiling of each limit a `raiseLimitAndContinue` may raise, from the installation's. */
export function ceilingOf(limit: string, ceilings: WorkflowCeilings): number {
  const table: Record<string, number> = {
    maxCostUsd: ceilings.maxCostUsd ?? Number.POSITIVE_INFINITY,
    timeout: ceilings.timeoutMs ?? Number.POSITIVE_INFINITY,
    maxSessions: ceilings.maxSessions,
    maxVisits: ceilings.maxVisits,
    maxIterations: ceilings.maxIterations,
  };
  return table[limit] ?? 0;
}

/** The key a limit has in the run's `limits`. */
export const LIMIT_KEYS: Readonly<Record<string, string>> = {
  maxCostUsd: 'maxCostUsd',
  timeout: 'timeoutMs',
  maxSessions: 'maxSessions',
};

/** The value asked for, as a number — a duration for `timeout`. `null` when it is none. */
export function valueOf(limit: string, value: number | string | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const parsed = limit === 'timeout' ? parseDuration(value) : Number(value);
  return parsed !== null && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * The entry and the error a remediation names, when it is open and offers the verb.
 *
 * @throws {WorkflowRemediationStaleError} closed, or not offering it — with who remedied it (S-116)
 */
function openError(
  run: StoredRun,
  request: RemediationRequest,
): { readonly entry: RunStepRecord; readonly error: RunError } {
  const entry = run.steps.find((candidate) => candidate.seq === request.error) ?? null;
  const error = runErrorOf(entry?.error ?? null);
  if (
    entry === null ||
    error === null ||
    !error.open ||
    !error.remediations.includes(request.action)
  ) {
    throw new WorkflowRemediationStaleError(run.id, lastBy(run, request.error));
  }
  return { entry, error };
}

/** Who remedied the error at [seq] last, from where, when and how — what a `409` says (S-116, S-191). */
function lastBy(run: StoredRun, seq: number): LastRemediation | null {
  const last = run.remediations.filter((remediation) => remediation.errorSeq === seq).at(-1);
  return last === undefined
    ? null
    : { by: last.by, from: last.from, at: last.at, action: last.action };
}

/**
 * The remediations of a run's errors (plan 32, B-23; proposal §11.3): `retry`, `stop`,
 * `raiseLimitAndContinue`, `resumeConversation`, `resumeWithOldVersion`.
 *
 * Applied in the line of the run, in one transition that closes the error, writes what was applied
 * and moves the run — the run goes back to `running` **in the same record** (S-112). An error no
 * longer open, or that does not offer the verb, is `409` with who remedied it (S-116); two screens at
 * once: one applies, the other finds it closed (S-117).
 */
export class WorkflowRunRemediations {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly executor: WorkflowRunExecutor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly ceilings: WorkflowCeilings,
    private readonly trail: WorkflowTrail,
    // Plan 34: the remediations of the chained work, and the decisions of an escalated error.
    private readonly work: WorkRemediations | null = null,
    private readonly escalations: RunEscalations | null = null,
  ) {}

  /**
   * @throws {WorkflowRunNotFoundError} none of the caller's
   * @throws {WorkflowRemediationStaleError} the error is closed, or does not offer [request.action]
   * @throws {WorkflowInputsInvalidError} a raised limit that is not above the current, or is above
   *   the installation's ceiling (S-113)
   */
  async apply(request: RemediationRequest): Promise<RemediationOutcome> {
    const run = await this.executor.exclusive(request.runId, () => this.applyInLine(request));
    if (run.status === 'running') {
      this.executor.kick(run.id);
    }
    return { run, applied: true };
  }

  private async applyInLine(request: RemediationRequest): Promise<StoredRun> {
    const run = await this.runs.read(request.runId, request.userId);
    if (run === null) {
      throw new WorkflowRunNotFoundError(request.runId);
    }
    // An imported run is history: no remediation reaches it (plan 33, D-23) — asked before its
    // definition, which a loose version may not have.
    assertControllable(run);
    const definition = await this.executor.definitionOf(run);
    if (definition === null) {
      throw new WorkflowRunNotFoundError(request.runId);
    }
    const { entry, error } = openError(run, request);

    const now = this.clock.now();
    const worked = await this.work?.changeOf(run, definition, entry, error, request, now);
    const change = worked?.change ?? this.changeOf(run, definition, entry, error, request);
    const record: RunRemediationRecord = {
      id: this.ids.next(),
      errorSeq: entry.seq,
      action: request.action,
      text: request.text ?? null,
      by: request.userId,
      from: request.from,
      at: now,
      outcome: 'applied',
    };
    const after = await this.executor.write(run, definition, `remediation:${request.action}`, {
      ...change,
      steps: [{ ...entry, error: { ...closedError(error) } }],
      remediation: record,
    });
    if (after === null) {
      throw new WorkflowRemediationStaleError(run.id, null);
    }
    await this.afterApplied(after, definition, entry, change, worked);
    await this.trail.record({
      userId: run.userId,
      kind: 'workflow.remediated',
      subjectId: run.id,
      subjectLabel: run.workflowName,
      details: {
        action: request.action,
        error: error.kind,
        step: entry.step,
        from: request.from,
        // The point a run changed version at (S-90): the version it ran, and the one it goes on in.
        ...(change.version === undefined
          ? {}
          : { fromVersion: run.version, toVersion: change.version }),
      },
      at: now,
    });
    return after;
  }

  /**
   * What follows a remediation written: the deadline armed again for new limits, the decision the
   * error opened withdrawn — answered this way or another (S-102) —, the loop going on past a skipped
   * batch.
   */
  private async afterApplied(
    after: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    change: RunTransition,
    worked: WorkChange | null | undefined,
  ): Promise<void> {
    if (change.limits !== undefined) {
      this.executor.armRunDeadline(after);
    }
    await this.escalations?.withdraw(after, entry.seq);
    if (worked?.continueLoop !== undefined) {
      await this.executor.afterItemSettled(after, definition, worked.continueLoop);
    }
  }

  /** What the verb does to the run. */
  private changeOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    error: RunError,
    request: RemediationRequest,
  ): RunTransition {
    const now = this.clock.now();
    if (request.action === 'stop') {
      return { status: 'stopped', finishedAt: now, position: null, wait: null };
    }
    if (request.action === 'raiseLimitAndContinue') {
      return this.raised(run, definition, entry, error, request.value);
    }
    if (request.action === 'ignoreAndContinue') {
      // The step once more, settled `skipped` with the error as its reason (plan 37, D-17).
      const position = { ...nextAttemptOf(run, entry, now), ignored: error.kind };
      return { status: 'running', finishedAt: null, position, wait: null };
    }
    const resumeFrom = request.action === 'resumeConversation' ? entry.seq : null;
    return {
      status: 'running',
      finishedAt: null,
      position: positionOf(entry.step, nextSeq(run), entry.attempt + 1, now, resumeFrom),
      wait: null,
    };
  }

  /** The limit that was passed, raised — never past the installation's (S-113) —, and the run on from there. */
  private raised(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    error: RunError,
    raw: number | string | undefined,
  ): RunTransition {
    const limit = String(error.params['limit']);
    const value = valueOf(limit, raw);
    const step = stepOf(definition, entry.step);
    const current =
      limit === 'maxVisits' && step !== undefined
        ? maxVisitsOf(run, step)
        : Number(error.params['max']);
    if (value === null || value <= current) {
      throw new WorkflowInputsInvalidError([{ field: 'value', rule: 'aboveCurrent' }]);
    }
    if (value > ceilingOf(limit, this.ceilings)) {
      throw new WorkflowInputsInvalidError([{ field: 'value', rule: 'aboveCeiling' }]);
    }

    const now = this.clock.now();
    const limits = raisedLimits(run.limits, limit, entry.step, value);
    return {
      status: 'running',
      finishedAt: null,
      limits,
      position: positionOf(entry.step, nextSeq(run), entry.attempt + 1, now),
      wait: null,
    };
  }
}

/**
 * The limits of a run with [limit] raised to [value]: the visits and the iterations of one step
 * (plan 34, S-30) by its name, the others of the whole run.
 */
function raisedLimits(
  limits: Readonly<Record<string, unknown>>,
  limit: string,
  step: string,
  value: number,
): Readonly<Record<string, unknown>> {
  const perStep = PER_STEP_LIMITS[limit];
  if (perStep !== undefined) {
    const current = (limits[perStep] ?? {}) as Record<string, number>;
    return { ...limits, [perStep]: { ...current, [step]: value } };
  }
  return {
    ...limits,
    [LIMIT_KEYS[limit] ?? limit]: limit === 'maxCostUsd' ? value.toFixed(2) : value,
  };
}

/** The limits a step has of its own, and where the run keeps them raised. */
const PER_STEP_LIMITS: Readonly<Record<string, string>> = {
  maxVisits: 'visits',
  maxIterations: 'iterations',
};
