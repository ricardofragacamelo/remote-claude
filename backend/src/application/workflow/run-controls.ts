import type { Clock, IdGenerator } from '@domain/shared';
import {
  assertStepMove,
  WorkflowInputsInvalidError,
  WorkflowRunNotFoundError,
  WorkflowRunStateConflictError,
  assertControllable,
} from '@domain/workflow';
import type { WorkflowCeilings, WorkflowDefinition } from '@domain/workflow';
import type { WorkflowTrail } from './ports/run-engine.port';
import type { WorkflowSessions } from './ports/workflow-sessions.port';
import type {
  RunRemediationRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
import type { WorkflowRunExecutor } from './run-executor';
import { ceilingOf, LIMIT_KEYS, valueOf } from './run-remediations';
import { entryAt, holdOf, nextSeq, positionIn, positionOf, withHold } from './run-scope';

/** The controls of a run (proposal §11.2; plan 32, B-29). */
export const RUN_CONTROLS = ['pause', 'resume', 'stop', 'abort', 'continue'] as const;

export type RunControl = (typeof RUN_CONTROLS)[number];

/** Who asked for a control, and from where. */
export interface ControlCaller {
  readonly runId: string;
  readonly userId: string;
  /** `null` for the global switch, which no device asked for by run. */
  readonly from: 'web' | 'mobile' | null;
}

/** What a control did: the run as it is now, and whether this call changed it (S-151). */
export interface ControlOutcome {
  readonly run: StoredRun;
  readonly applied: boolean;
}

/** The limits a run can be given while it goes (§11.2) — each within the installation's ceiling. */
export interface LimitChanges {
  readonly maxCostUsd?: number;
  /** A duration (`2h`) or milliseconds. */
  readonly timeout?: number | string;
  readonly maxSessions?: number;
}

/** What a control comes to on a run in a given state: a change, nothing, or a refusal. */
type Plan = { readonly kind: 'change'; readonly change: RunTransition } | { readonly kind: 'none' };

const NOTHING: Plan = { kind: 'none' };

/** A session's turn — or any wait — is in course: the control waits for its end (§11.2). */
function inCourse(run: StoredRun): boolean {
  return run.status === 'running' || run.status === 'waiting';
}

/** The entry the run is on, while one is in course. */
function currentEntry(run: StoredRun): RunStepRecord | null {
  const position = positionIn(run);
  const entry = position === null ? null : entryAt(run, position.seq);
  return entry !== null && (entry.status === 'running' || entry.status === 'waiting')
    ? entry
    : null;
}

/**
 * The controls of a run (plan 32, B-29), each in the line of the run — two at once end in a coherent
 * state, one after the other (S-150) — and idempotent: the same control in the same state changes
 * nothing and answers so (S-151); one that does not apply to the state is `409`.
 *
 * - **pause** and **stop** wait for the safe point: the step in course — a turn, a decision, a time —
 *   ends, and the next one does not start (S-146, S-147). Until then the run holds the request;
 * - **resume** goes on from where it paused; **continue** takes a stopped run up at the step it
 *   stopped at;
 * - **abort** interrupts the session now, the step in course is `cancelled`, the run `stopped` (S-148).
 *
 * Every control applied is an entry in the run (who, from where, when) and a fact of the trail.
 */
export class WorkflowRunControls {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly executor: WorkflowRunExecutor,
    private readonly sessions: WorkflowSessions,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly ceilings: WorkflowCeilings,
    private readonly trail: WorkflowTrail | null = null,
  ) {}

  /**
   * @throws {WorkflowRunNotFoundError} none of the caller's
   * @throws {WorkflowRunStateConflictError} the control does not apply to the state of the run
   */
  async apply(caller: ControlCaller, control: RunControl): Promise<ControlOutcome> {
    const outcome = await this.inLine(caller, control, (run) =>
      this.planOf(run, control, 'person'),
    );
    if (control === 'continue' && outcome.applied) {
      // The deadline of the run went with its stop; it counts again, from its start (D-44).
      this.executor.armRunDeadline(outcome.run);
    }
    return this.started(outcome);
  }

  /**
   * Orientation (§11.2, S-149): [text] goes into the session of the step in course — into its queue
   * when a turn runs. Kept on the entry of the step; never in the trail.
   *
   * @throws {WorkflowRunStateConflictError} no session of the run is live
   */
  async guide(caller: ControlCaller, text: string): Promise<ControlOutcome> {
    return this.inLine(caller, 'guidance', async (run) => {
      const entry = currentEntry(run);
      const session = entry?.session ?? null;
      if (entry === null || session === null || !this.sessions.isLive(session.id, run.userId)) {
        throw new WorkflowRunStateConflictError(run.id, run.status, 'guidance');
      }
      await this.sessions.prompt(session.id, run.userId, text);
      return { kind: 'change', change: { steps: [{ ...entry, guidance: text }] } };
    });
  }

  /**
   * New limits while the run goes (§11.2, S-152): each above zero and within the installation's
   * ceiling — `400` otherwise —, the deadline of the run armed again.
   *
   * @throws {WorkflowInputsInvalidError} a limit at zero or past the ceiling
   * @throws {WorkflowRunStateConflictError} the run ended
   */
  async setLimits(caller: ControlCaller, changes: LimitChanges): Promise<ControlOutcome> {
    const outcome = await this.inLine(caller, 'limits', (run) => {
      if (run.status === 'succeeded' || run.status === 'stopped') {
        throw new WorkflowRunStateConflictError(run.id, run.status, 'limits');
      }
      return { kind: 'change', change: { limits: this.limitsOf(run, changes) } };
    });
    if (outcome.applied) {
      this.executor.armRunDeadline(outcome.run);
    }
    return outcome;
  }

  /** The global switch turned on (S-153): every run of [userId] pauses at its safe point. */
  async pauseAll(userId: string): Promise<number> {
    return this.everyRun(userId, (run) => this.planOf(run, 'pause', 'switch'));
  }

  /** The global switch turned off: what it paused goes on — and only that. */
  async resumeAll(userId: string): Promise<number> {
    return this.everyRun(userId, (run) =>
      holdOf(run)?.by === 'switch' ? this.planOf(run, 'resume', 'switch') : NOTHING,
    );
  }

  private async everyRun(
    userId: string,
    plan: (run: StoredRun) => Plan | Promise<Plan>,
  ): Promise<number> {
    let applied = 0;
    for (const head of await this.runs.activeRuns()) {
      if (head.userId === userId) {
        const outcome = await this.inLine({ runId: head.id, userId, from: null }, 'switch', plan);
        applied += outcome.applied ? 1 : 0;
        this.started(outcome);
      }
    }
    return applied;
  }

  /** The run, read in its line, the control planned and written with its entry and its trail. */
  private inLine(
    caller: ControlCaller,
    name: string,
    plan: (run: StoredRun) => Plan | Promise<Plan>,
  ): Promise<ControlOutcome> {
    return this.executor.exclusive(caller.runId, async () => {
      const loaded = await this.readOwn(caller);
      const planned = await plan(loaded.run);
      if (planned.kind === 'none') {
        return { run: loaded.run, applied: false };
      }
      return this.written(caller, name, loaded, planned.change);
    });
  }

  private async readOwn(
    caller: ControlCaller,
  ): Promise<{ readonly run: StoredRun; readonly definition: WorkflowDefinition }> {
    const run = await this.runs.read(caller.runId, caller.userId);
    if (run === null) {
      throw new WorkflowRunNotFoundError(caller.runId);
    }
    // An imported run is history: no control reaches it (plan 33, D-23) — asked before its
    // definition, which a loose version may not have.
    assertControllable(run);
    const definition = await this.executor.definitionOf(run);
    if (definition === null) {
      throw new WorkflowRunNotFoundError(caller.runId);
    }
    return { run, definition };
  }

  private async written(
    caller: ControlCaller,
    name: string,
    loaded: { readonly run: StoredRun; readonly definition: WorkflowDefinition },
    change: RunTransition,
  ): Promise<ControlOutcome> {
    const { run, definition } = loaded;
    const now = this.clock.now();
    const record: RunRemediationRecord = {
      id: this.ids.next(),
      errorSeq: null,
      action: name,
      text: null,
      by: caller.userId,
      from: caller.from,
      at: now,
      outcome: 'applied',
    };
    const after = await this.executor.write(run, definition, `control:${name}`, {
      ...change,
      remediation: record,
    });
    if (after === null) {
      throw new WorkflowRunStateConflictError(run.id, run.status, name);
    }
    await this.trail?.record({
      userId: run.userId,
      kind: 'workflow.controlled',
      subjectId: run.id,
      subjectLabel: run.workflowName,
      details: { control: name, from: caller.from, status: after.status },
      at: now,
    });
    return { run: after, applied: true };
  }

  /** A run a control took up again goes on now. */
  private started(outcome: ControlOutcome): ControlOutcome {
    if (outcome.applied && outcome.run.status === 'running') {
      this.executor.kick(outcome.run.id);
    }
    return outcome;
  }

  private planOf(
    run: StoredRun,
    control: RunControl,
    by: 'person' | 'switch',
  ): Plan | Promise<Plan> {
    switch (control) {
      case 'pause':
        return this.pausePlan(run, by);
      case 'resume':
        return this.resumePlan(run);
      case 'stop':
        return this.stopPlan(run);
      case 'abort':
        return this.abortPlan(run);
      default:
        return this.continuePlan(run);
    }
  }

  private pausePlan(run: StoredRun, by: 'person' | 'switch'): Plan {
    const hold = holdOf(run);
    if (run.status === 'paused' || hold?.kind === 'pause') {
      return NOTHING;
    }
    if (!inCourse(run) || hold !== null) {
      // The switch passes over a run that cannot pause — queued, ended, stopping —; a person is told.
      if (by === 'switch') {
        return NOTHING;
      }
      throw new WorkflowRunStateConflictError(run.id, run.status, 'pause');
    }
    return { kind: 'change', change: { position: withHold(run.position, { kind: 'pause', by }) } };
  }

  private resumePlan(run: StoredRun): Plan {
    const hold = holdOf(run);
    if (run.status === 'paused') {
      return {
        kind: 'change',
        change: { status: 'running', position: withHold(run.position, null) },
      };
    }
    if (inCourse(run)) {
      return hold?.kind === 'pause'
        ? { kind: 'change', change: { position: withHold(run.position, null) } }
        : NOTHING;
    }
    throw new WorkflowRunStateConflictError(run.id, run.status, 'resume');
  }

  private stopPlan(run: StoredRun): Plan {
    if (run.status === 'stopped' || holdOf(run)?.kind === 'stop') {
      return NOTHING;
    }
    if (inCourse(run)) {
      const by = holdOf(run)?.by ?? 'person';
      return { kind: 'change', change: { position: withHold(run.position, { kind: 'stop', by }) } };
    }
    return this.stoppedNow(run, 'stop');
  }

  private async abortPlan(run: StoredRun): Promise<Plan> {
    if (run.status === 'stopped') {
      return NOTHING;
    }
    const entry = currentEntry(run);
    if (!inCourse(run) || entry === null) {
      return this.stoppedNow(run, 'abort');
    }
    if (entry.session !== null && this.sessions.isLive(entry.session.id, run.userId)) {
      await this.sessions.interrupt(entry.session.id, run.userId);
    }
    const cancelled: RunStepRecord = {
      ...entry,
      status: assertStepMove(entry.status, 'cancelled'),
      finishedAt: this.clock.now(),
    };
    return {
      kind: 'change',
      change: { status: 'stopped', finishedAt: this.clock.now(), wait: null, steps: [cancelled] },
    };
  }

  private continuePlan(run: StoredRun): Plan {
    if (inCourse(run)) {
      return NOTHING;
    }
    const position = positionIn(run);
    if (run.status !== 'stopped' || position === null) {
      throw new WorkflowRunStateConflictError(run.id, run.status, 'continue');
    }
    // The step an abort cancelled is tried again — another attempt, not another visit.
    const cancelled = entryAt(run, position.seq);
    const attempt = cancelled?.step === position.step ? cancelled.attempt + 1 : 1;
    return {
      kind: 'change',
      change: {
        status: 'running',
        finishedAt: null,
        position: positionOf(position.step, nextSeq(run), attempt, this.clock.now()),
      },
    };
  }

  /** Stopped at once: nothing is in course to wait for. A run already over cannot stop. */
  private stoppedNow(run: StoredRun, control: string): Plan {
    if (run.status === 'succeeded') {
      throw new WorkflowRunStateConflictError(run.id, run.status, control);
    }
    return {
      kind: 'change',
      change: { status: 'stopped', finishedAt: this.clock.now(), wait: null },
    };
  }

  private limitsOf(run: StoredRun, changes: LimitChanges): Readonly<Record<string, unknown>> {
    const limits: Record<string, unknown> = { ...run.limits };
    for (const [limit, raw] of Object.entries(changes) as [string, number | string | undefined][]) {
      if (raw === undefined) {
        continue;
      }
      const value = valueOf(limit, raw);
      if (value === null) {
        throw new WorkflowInputsInvalidError([{ field: limit, rule: 'positive' }]);
      }
      if (value > ceilingOf(limit, this.ceilings)) {
        throw new WorkflowInputsInvalidError([{ field: limit, rule: 'aboveCeiling' }]);
      }
      limits[LIMIT_KEYS[limit] ?? limit] = limit === 'maxCostUsd' ? value.toFixed(2) : value;
    }
    return limits;
  }
}
