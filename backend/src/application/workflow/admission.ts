import type { Clock, IdGenerator } from '@domain/shared';
import { interpolate, workFolderOf, WorkflowInputsInvalidError } from '@domain/workflow';
import type { WorkflowCeilings, WorkflowLimits } from '@domain/workflow';
import type { AdmissionObserver } from './ports/workflow-activations.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { NewRun, WorkflowRunRepository } from './ports/workflow-run.repository';
import type { IndexedWorkflow } from './trigger-index';
import type { TriggerFact } from './trigger-fact';

/** How long, back from now, `maxRunsPerHour` counts. */
const HOUR_MS = 3_600_000;

/** What a run refused by its rate is told to wait, at the least. */
export const RATE_RETRY_SECONDS = 60;

/** Who ran a workflow by hand, from where, and with what (B-17). */
export interface ManualRun {
  readonly by: string;
  readonly from: 'web' | 'mobile';
  readonly inputs: Readonly<Record<string, unknown>>;
  /** The language of the request that started it (plan 37, D-28) — `null` when none was said. */
  readonly locale?: string | null;
}

/** Why a run was not admitted — counted and logged, never silent (B-18). */
export type DiscardReason =
  'heldFull' | 'depth' | 'rate' | 'concurrency' | 'duplicate' | 'workspaceBusy';

/** What the admission did with a fact. */
export type AdmissionOutcome =
  | { readonly kind: 'created'; readonly runId: string }
  | { readonly kind: 'held' }
  | {
      readonly kind: 'discarded';
      readonly reason: DiscardReason;
      readonly limit: number;
      /** `workspaceBusy`: the folder, and the run that holds it (S-117). */
      readonly folder?: string;
      readonly holder?: string | null;
    };

/** The queue of the global switch (D-18): how many triggers per workflow, and for how long. */
export interface HeldQueueSettings {
  readonly max: number;
  readonly ttlMs: number;
}

/** The lower of two limits, where `null` is none. */
function lowerOf(limit: number | null, ceiling: number | null): number | null {
  if (limit === null || ceiling === null) {
    return limit ?? ceiling;
  }
  return Math.min(limit, ceiling);
}

/**
 * The limits of a run: the workflow's, never above the installation's ceiling (§6.9). Time and cost
 * are `null` when neither says one (D-84).
 */
export function effectiveLimits(
  limits: WorkflowLimits,
  ceilings: WorkflowCeilings,
  inputs: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const cost =
    typeof limits.maxCostUsd === 'string'
      ? costFromInputs(limits.maxCostUsd, inputs)
      : limits.maxCostUsd;
  return {
    maxDepth: Math.min(limits.maxDepth, ceilings.maxDepth),
    maxRunsPerHour: Math.min(limits.maxRunsPerHour, ceilings.maxRunsPerHour),
    timeoutMs: lowerOf(limits.timeoutMs, ceilings.timeoutMs),
    maxCostUsd: lowerOf(cost, ceilings.maxCostUsd)?.toFixed(2) ?? null,
    maxSessions: Math.min(limits.maxSessions, ceilings.maxSessions),
    concurrency: limits.concurrency,
    maxParallel: Math.min(limits.maxParallel, ceilings.maxParallel),
    maxIterations: Math.min(limits.maxIterations, ceilings.maxIterations),
    maxVisits: ceilings.maxVisits,
  };
}

/**
 * A cost ceiling a template reads from the inputs (§9.8) — none when the input was left empty.
 *
 * @throws {WorkflowInputsInvalidError} something was written and it is no amount: only an empty
 * input means "no limit", never a mistyped one (D-84)
 */
function costFromInputs(
  template: string,
  inputs: Readonly<Record<string, unknown>>,
): number | null {
  const written = textIn(template, inputs);
  if (written === '') {
    return null;
  }
  const cost = Number(written);
  if (!Number.isFinite(cost) || cost <= 0) {
    const field = /\binputs\.([\w-]+)/.exec(template)?.[1] ?? 'maxCostUsd';
    throw new WorkflowInputsInvalidError([{ field, rule: 'positive' }]);
  }
  return cost;
}

/** What a template says with these inputs — nothing when it names one nobody gave. */
function textIn(template: string, inputs: Readonly<Record<string, unknown>>): string {
  try {
    return interpolate(template, { inputs }).trim();
  } catch {
    return '';
  }
}

/** What a run starts with: the inputs of a click, of a parent's `workflow.run` step, or none. */
function inputsOf(fact: TriggerFact, manual: ManualRun | null): Readonly<Record<string, unknown>> {
  return manual?.inputs ?? fact.inputs ?? {};
}

/** The run a fact admitted becomes, in `queued`, one deeper in the chain than what started it. */
function newRun(
  runId: string,
  entry: IndexedWorkflow,
  fact: TriggerFact,
  manual: ManualRun | null,
  limits: Readonly<Record<string, unknown>>,
  now: Date,
): NewRun {
  return {
    id: runId,
    userId: entry.userId,
    workflowId: entry.workflowId,
    versionId: entry.versionId,
    version: entry.version,
    workflowName: entry.name,
    trigger: {
      on: fact.on,
      by: manual?.by ?? null,
      from: manual?.from ?? null,
      at: now.toISOString(),
      eventId: fact.eventId,
      data: { ...fact.data },
    },
    inputs: inputsOf(fact, manual),
    depth: fact.depth + 1,
    parentRunId: fact.parentRunId ?? null,
    limits,
    costUnit: 'usd',
    // The language of the click; with none, of the activation in force (plan 37, D-21, D-28).
    locale: manual?.locale ?? entry.locale ?? null,
    createdAt: now,
  };
}

/**
 * Whether a fact becomes a run of a workflow (plan 32, B-18), in this order: the global switch —
 * which holds it instead (D-18) —, the depth of the chain, the runs of the last hour, the concurrency
 * — `skip`, `queue`, `parallel` up to `maxParallel` (D-17) —, and the key of the trigger written in
 * the same transaction that creates the run (S-87). A run refused is counted and logged.
 */
export class WorkflowAdmission {
  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly runs: WorkflowRunRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly ceilings: WorkflowCeilings,
    private readonly held: HeldQueueSettings,
    private readonly observer: AdmissionObserver,
  ) {}

  /**
   * @param skipPause the switch was already looked at — the drain of the queue
   */
  async admit(
    entry: IndexedWorkflow,
    fact: TriggerFact,
    manual: ManualRun | null,
    skipPause = false,
  ): Promise<AdmissionOutcome> {
    if (!skipPause && (await this.workflows.paused(entry.userId))) {
      return this.hold(entry, fact, manual);
    }

    const inputs = inputsOf(fact, manual);
    const limits = effectiveLimits(entry.definition.limits, this.ceilings, inputs);
    const refusal = await this.refusal(entry, fact, limits);
    if (refusal !== null) {
      return this.discard(entry, fact, refusal.reason, refusal.limit);
    }

    const runId = this.ids.next();
    const run = newRun(runId, entry, fact, manual, limits, this.clock.now());
    // A run of work holds its folder until it finishes, unless it works in a worktree (D-19).
    const git = entry.definition.git;
    const workFolder =
      git === null || git.worktree ? null : workFolderOf(entry.definition, { inputs: run.inputs });
    const created = await this.runs.create(
      { ...run, workFolder },
      {
        workflowId: entry.workflowId,
        eventId: fact.eventId,
      },
    );
    if (created === 'duplicate') {
      return this.discard(entry, fact, 'duplicate', 1);
    }
    if (created === 'busy') {
      const folder = workFolder as string;
      const holder = await this.runs.holderOf(folder);
      return this.discard(entry, fact, 'workspaceBusy', 1, { folder, holder });
    }
    this.observer.admitted(entry.workflowId, runId);
    return { kind: 'created', runId };
  }

  /** The first limit the run passes, or `null`. */
  private async refusal(
    entry: IndexedWorkflow,
    fact: TriggerFact,
    limits: Readonly<Record<string, unknown>>,
  ): Promise<{ readonly reason: DiscardReason; readonly limit: number } | null> {
    const maxDepth = limits['maxDepth'] as number;
    if (fact.depth + 1 > maxDepth) {
      return { reason: 'depth', limit: maxDepth };
    }
    const perHour = limits['maxRunsPerHour'] as number;
    const since = new Date(this.clock.now().getTime() - HOUR_MS);
    if ((await this.runs.countCreatedSince(entry.workflowId, since)) >= perHour) {
      return { reason: 'rate', limit: perHour };
    }
    const concurrency = limits['concurrency'];
    if (concurrency === 'queue') {
      return null;
    }
    const allowed = concurrency === 'parallel' ? (limits['maxParallel'] as number) : 1;
    if ((await this.runs.activeCount(entry.workflowId)) >= allowed) {
      return { reason: 'concurrency', limit: allowed };
    }
    return null;
  }

  /** The switch is on: the trigger waits in the queue, within its ceiling (D-18, S-86, S-255). */
  private async hold(
    entry: IndexedWorkflow,
    fact: TriggerFact,
    manual: ManualRun | null,
  ): Promise<AdmissionOutcome> {
    if ((await this.workflows.heldCountOf(entry.workflowId)) >= this.held.max) {
      return this.discard(entry, fact, 'heldFull', this.held.max);
    }
    const now = this.clock.now();
    const outcome = await this.workflows.hold({
      id: this.ids.next(),
      userId: entry.userId,
      workflowId: entry.workflowId,
      eventId: fact.eventId,
      fact: {
        on: fact.on,
        depth: fact.depth,
        data: fact.data,
        workflowId: fact.workflowId ?? null,
      },
      manual: manual === null ? null : { ...manual },
      receivedAt: now,
      expiresAt: new Date(now.getTime() + this.held.ttlMs),
    });
    return outcome === 'held' ? { kind: 'held' } : this.discard(entry, fact, 'duplicate', 1);
  }

  private discard(
    entry: IndexedWorkflow,
    fact: TriggerFact,
    reason: DiscardReason,
    limit: number,
    busy: { readonly folder: string; readonly holder: string | null } | null = null,
  ): AdmissionOutcome {
    this.observer.discarded(entry.workflowId, fact.eventId, reason);
    return { kind: 'discarded', reason, limit, ...(busy ?? {}) };
  }
}
