import type { Clock } from '@domain/shared';
import {
  addCost,
  assertRunMove,
  assertStepMove,
  buildDefinition,
  closedError,
  diagnosisBefore,
  fallbackOf,
  isRunActive,
  loopOf,
  nextOf,
  parseDuration,
  PLAN_32_REMEDIATIONS,
  reached,
  runError,
  SETTLED_RUN_STATUSES,
  stepOf,
} from '@domain/workflow';
import type {
  RemediationContext,
  RunErrorDraft,
  RunStatus,
  StepTarget,
  WorkflowDefinition,
  WorkflowStep,
} from '@domain/workflow';
import type { CancelScheduled, Scheduler } from '@application/shared';
import type { WorkflowInstallation } from './ports/workflow-installation.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type {
  RunItemRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
import { handoffIn, itemAt, itemOnStart, itemText, movedItem } from './run-items';
import { runLimit } from './run-limits';
import { LoopFlow } from './run-loop-flow';
import type { RunEscalations } from './run-escalations';
import type { RunGit } from './run-git';

/** A remediation the profile decided — the run it is for, and the rest the remediations read. */
export interface ProfileRemedy {
  readonly runId: string;
}

/**
 * What a run's profile decides without a person (plan 34, B-22), as the executor sees it — the
 * `RunAutonomy` of the remediations, which the executor cannot import without a cycle.
 */
export interface RunProfile {
  remedyOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
  ): ProfileRemedy | null;
  restartOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
  ): ProfileRemedy | null;
  apply(request: ProfileRemedy): Promise<void>;
}
import { RunLimitReachedError } from './ports/workflow-action.port';
import type {
  ActionContext,
  ActionOutcome,
  PendingInteraction,
  StepSession,
  WaitFact,
  WorkflowActionRegistry,
} from './ports/workflow-action.port';
import type { RunEvents, RunNoticeKind, RunSessions } from './ports/run-engine.port';
import {
  entryAt,
  holdOf,
  maxVisitsOf,
  nextSeq,
  positionIn,
  positionOf,
  scopeOf,
  heldAt,
  visitOf,
} from './run-scope';
import type { RunPosition } from './run-scope';

/** How many moves one drive makes before it lets go — a bound no workflow within its visits reaches. */
const DRIVE_GUARD = 1_000;

/** The notice each state a run reaches is (§6.6). */
const NOTICE_OF: Partial<Record<RunStatus, RunNoticeKind>> = {
  paused: 'runPaused',
  stopped: 'runStopped',
  succeeded: 'runFinished',
  failed: 'runFailed',
};

/** The run, as the step acting on it last saw it — a claim of a session moves it under the step. */
interface Holder {
  run: StoredRun;
}

/** The name of what a handler threw — never its message, which may carry what the agent said. */
function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/**
 * The executor of the runs (plan 32, B-19…B-22; proposal §8.3): takes a run out of `queued` and walks
 * it through its steps, by their `next`, counting visits, applying `onError` and `onExhausted`.
 *
 * - **The database is the truth** (D-19): every move is a transition guarded by `row_version`, and it
 *   is written **before** the action it announces (S-96) — a step is `running` before its handler is
 *   called, so a failure to open a session leaves it `failed`, never `pending` with a session open.
 * - **One executor per run** (S-97): the work on a run — a drive, a fact, a deadline, a cost, a
 *   remediation — goes in a line of its own, one at a time; across processes the `row_version`
 *   leaves a second writer with nothing to write.
 * - **A wait holds nothing** (S-98): a step waiting for a turn, a decision or a child run is a row of
 *   `workflow_waits`, and the only thing armed is its deadline, on the {@link Scheduler}.
 */
export class WorkflowRunExecutor {
  private readonly lines = new Map<string, Promise<unknown>>();
  private readonly timers = new Map<string, CancelScheduled>();
  private readonly definitions = new Map<string, WorkflowDefinition>();
  private escalations: RunEscalations | null = null;
  private autonomy: RunProfile | null = null;
  private runGit: RunGit | null = null;
  /** The loops (plan 34): entering one, a batch ending, the next starting. */
  private readonly loops = new LoopFlow({
    write: (run, definition, reason, change) => this.write(run, definition, reason, change),
    follow: (run, definition, target, steps, reason, from, items) =>
      this.follow(run, definition, target, steps, reason, from, items),
    failRunNow: (run, definition, entry, reason, items) =>
      this.failRunNow(run, definition, entry, reason, items),
    notify: (run, definition, kind, item) => {
      this.notify(run, definition, kind, item);
    },
    remediationContext: (step, definition) => this.remediationContext(step, null, definition),
    escalated: (runId, definition, entry) => this.escalate(runId, definition, entry),
    committed: (run, definition, item) => this.committed(run, definition, item),
    resumeParked: (run, definition, entry, answer, steps, items) =>
      this.resumeParked(run, definition, entry, answer, steps, items),
    now: () => this.clock.now(),
    matcher: () => this.matcher,
  });

  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly workflows: WorkflowRepository,
    private readonly actions: WorkflowActionRegistry,
    private readonly installation: WorkflowInstallation,
    private readonly sessions: RunSessions,
    private readonly events: RunEvents,
    private readonly clock: Clock,
    private readonly scheduler: Scheduler,
    private readonly available: readonly string[] = PLAN_32_REMEDIATIONS,
  ) {}

  /** Runs [work] in the line of [runId], after whatever is already in it (S-97). */
  exclusive<T>(runId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.lines.get(runId) ?? Promise.resolve();
    const next = previous.then(work, work);
    const settled = next.then(
      () => undefined,
      () => undefined,
    );
    this.lines.set(runId, settled);
    void settled.then(() => {
      if (this.lines.get(runId) === settled) {
        this.lines.delete(runId);
      }
    });
    return next;
  }

  /** Who opens the decision of an escalated batch (plan 34, B-18), once it exists. */
  attachEscalations(escalations: RunEscalations): void {
    this.escalations = escalations;
  }

  /** What the runs of work do with git (plan 34, B-20). */
  attachGit(runGit: RunGit): void {
    this.runGit = runGit;
  }

  /**
   * The git of a run of work, set up before its first step of work — after the preflight (S-130).
   * A git that cannot be set up fails the run there, its error open.
   *
   * @returns the run as it is after, or `null` when it did not go on
   */
  private async withGit(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
  ): Promise<StoredRun | null> {
    const runGit = this.runGit;
    if (
      runGit === null ||
      definition.git === null ||
      run.git != null ||
      step.action === 'preflight'
    ) {
      return run;
    }
    try {
      const git = await runGit.prepare(run, definition);
      return await this.write(run, definition, 'gitPrepared', { git });
    } catch (error) {
      this.events.crashed(run.id, error);
      await this.haltCurrent(run, definition, 'failed', {
        kind: 'sessionFailed',
        params: { cause: 'gitUnavailable' },
      });
      return null;
    }
  }

  /** A batch that ended done, with its commit (S-112) — as it was, when the commit failed. */
  private async committed(
    run: StoredRun,
    definition: WorkflowDefinition,
    item: RunItemRecord,
  ): Promise<RunItemRecord> {
    const runGit = this.runGit;
    if (runGit === null || item.status !== 'done') {
      return item;
    }
    try {
      const commit = await runGit.commitItem(run, definition, item);
      return commit === null ? item : { ...item, commit: { ...commit } };
    } catch (error) {
      this.events.crashed(run.id, error);
      return item;
    }
  }

  /** The one commit of a run that commits at its end (S-113). */
  private async committedAtEnd(run: StoredRun, definition: WorkflowDefinition): Promise<void> {
    try {
      await this.runGit?.commitEnd(run, definition);
    } catch (error) {
      this.events.crashed(run.id, error);
    }
  }

  /** What the runs' profiles decide without a person (plan 34, B-22), once the remediations exist. */
  attachProfile(profile: RunProfile): void {
    this.autonomy = profile;
  }

  /** What the runs' profiles decide without a person, when attached (plan 34, B-22). */
  profile(): RunProfile | null {
    return this.autonomy;
  }

  /**
   * [request], applied after the work in course of the run — the profile deciding in the person's
   * place (S-133, S-135). Never awaited inside the run's line, which it waits for.
   */
  autoRemedy(request: ProfileRemedy | null): boolean {
    const autonomy = this.autonomy;
    if (request === null || autonomy === null) {
      return false;
    }
    void autonomy.apply(request).catch((error: unknown) => {
      this.events.crashed(request.runId, error);
    });
    return true;
  }

  /**
   * The decision of the error [entry] escalated, linked to the run (B-18). A failure to open it is
   * said, and leaves the error open in the panel — the run is already where it should be.
   */
  private async escalate(
    runId: string,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
  ): Promise<void> {
    const escalations = this.escalations;
    const run = await this.runs.read(runId, null);
    if (escalations === null || run === null) {
      return;
    }
    // A diagnosis the profile trusts is tried once more before a person is asked (S-133).
    if (this.autoRemedy(this.autonomy?.remedyOf(run, definition, entry) ?? null)) {
      return;
    }
    try {
      const decisionId = await escalations.open(run, definition, entry);
      if (decisionId !== null) {
        await this.write(run, definition, 'escalated', {
          decision: {
            decisionId,
            stepSeq: entry.seq,
            step: entry.step,
            itemIndex: entry.item?.index ?? null,
          },
        });
      }
    } catch (error) {
      this.events.crashed(runId, error);
    }
  }

  /**
   * After a batch was settled by hand — skipped, by a remediation or a control (plan 34, B-16) —:
   * the loop goes on, to the next batch or past its end.
   */
  async afterItemSettled(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
  ): Promise<boolean> {
    return this.loops.itemEnded(run, definition, loop, [], [], 'done');
  }

  /** Takes [runId] as far as it goes now — to a wait, the end or a failure. */
  advance(runId: string): Promise<void> {
    return this.exclusive(runId, () => this.drive(runId));
  }

  /** [advance], with whatever it throws said and swallowed — for a caller that does not wait. */
  kick(runId: string): void {
    this.unattended(runId, this.advance(runId));
  }

  /** Work on [runId] nobody waits for: what it throws is said, never left unhandled. */
  private unattended(runId: string, work: Promise<unknown>): void {
    work.catch((error: unknown) => {
      this.events.crashed(runId, error);
    });
  }

  /** Inside the line: the moves, until there is none to make. */
  async drive(runId: string): Promise<void> {
    for (let move = 0; move < DRIVE_GUARD; move += 1) {
      const loaded = await this.loaded(runId);
      if (loaded === null || !(await this.moveOnce(loaded.run, loaded.definition))) {
        return;
      }
    }
  }

  /** The run and the definition of its version, as they are now — `null` when either is gone. */
  async loaded(
    runId: string,
  ): Promise<{ readonly run: StoredRun; readonly definition: WorkflowDefinition } | null> {
    const run = await this.runs.read(runId, null);
    const definition = run === null ? null : await this.definitionOf(run);
    return run === null || definition === null ? null : { run, definition };
  }

  /** The definition of the version [run] pinned — read once per version. */
  async definitionOf(run: Pick<StoredRun, 'versionId'>): Promise<WorkflowDefinition | null> {
    const known = this.definitions.get(run.versionId);
    if (known !== undefined) {
      return known;
    }
    const version = await this.workflows.versionById(run.versionId);
    if (version === null || version.parsed === null) {
      return null;
    }
    const { definition } = buildDefinition(version.parsed, {
      home: this.installation.home,
      ceilings: this.installation.ceilings,
    });
    this.definitions.set(run.versionId, definition);
    return definition;
  }

  private moveOnce(run: StoredRun, definition: WorkflowDefinition): Promise<boolean> {
    if (run.status === 'queued') {
      return this.begin(run, definition);
    }
    return run.status === 'running' ? this.runStep(run, definition) : Promise.resolve(false);
  }

  /**
   * `queued` → `running`, at the first step, with the deadline of the whole run armed. A workflow of
   * `concurrency: queue` starts one at a time: the check and the start go in the line of the
   * workflow, and the next one starts when this one ends (S-82).
   */
  private begin(run: StoredRun, definition: WorkflowDefinition): Promise<boolean> {
    const workflowId = run.workflowId;
    if (run.limits['concurrency'] !== 'queue' || workflowId === null) {
      return this.start(run, definition);
    }
    return this.exclusive(`workflow:${workflowId}`, async () =>
      (await this.runs.startedCount(workflowId)) > 0 ? false : this.start(run, definition),
    );
  }

  private async start(run: StoredRun, definition: WorkflowDefinition): Promise<boolean> {
    const now = this.clock.now();
    const after = await this.write(run, definition, 'started', {
      status: 'running',
      startedAt: now,
      position: positionOf(definition.entry, nextSeq(run), 1, now),
    });
    if (after === null) {
      return false;
    }
    this.armRunDeadline(after);
    this.notify(after, definition, 'runStarted');
    return true;
  }

  /** The step at the position: written `running`, then acted on (S-96). */
  private async runStep(read: StoredRun, definition: WorkflowDefinition): Promise<boolean> {
    const position = positionIn(read);
    const step = position === null ? undefined : stepOf(definition, position.step);
    if (position === null || step === undefined || entryAt(read, position.seq) !== null) {
      return false;
    }
    const run = await this.withGit(read, definition, step);
    return run === null ? false : this.runStepAt(run, definition, step, position);
  }

  /** [step] at [position], its git set up: its visit counted, its entry written, acted on. */
  private async runStepAt(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    position: RunPosition,
  ): Promise<boolean> {
    const item = itemAt(run, definition, step.name);
    const visit = visitOf(run, step.name, position.attempt, item);
    if (visit > maxVisitsOf(run, step)) {
      return this.exhausted(run, definition, step, position);
    }

    const { entry, started } = await this.startEntry(run, definition, step, position, visit, item);
    if (started === null) {
      return false;
    }
    this.armStepDeadline(started, step, entry);
    const resume = position.resumeFrom === null ? null : entryAt(run, position.resumeFrom);
    const holder: Holder = { run: started };
    // A step a person chose to go past (plan 37, D-17) is not acted on: it is skipped, with why.
    const outcome: ActionOutcome =
      position.ignored === null
        ? await this.act(holder, definition, step, entry, resume?.session ?? null)
        : { kind: 'succeeded', output: { ignored: position.ignored }, skipped: true };
    return this.settle(holder.run, definition, step, entry, outcome);
  }

  /** The entry of [step] written `running` — and its batch, inside a loop, moved for it (B-05). */
  private async startEntry(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    position: RunPosition,
    visit: number,
    item: RunItemRecord | null,
  ): Promise<{ entry: RunStepRecord; started: StoredRun | null }> {
    const entry = this.freshEntry(step, position, visit, item);
    const moved = item === null ? null : itemOnStart(item, step, this.clock.now());
    const started = await this.write(run, definition, 'stepStarted', {
      steps: [entry],
      ...(moved === null ? {} : { items: [moved] }),
    });
    return { entry, started };
  }

  private freshEntry(
    step: WorkflowStep,
    position: RunPosition,
    visit: number,
    item: RunItemRecord | null = null,
  ): RunStepRecord {
    return {
      seq: position.seq,
      step: step.name,
      action: step.action,
      item: item === null ? null : { index: item.index, value: itemText(item) },
      visit,
      attempt: position.attempt,
      status: 'running',
      startedAt: this.clock.now(),
      finishedAt: null,
      cost: null,
      session: null,
      prompt: null,
      output: null,
      error: null,
      guidance: position.guidance,
      waitingFor: null,
    };
  }

  /** The handler of the step's action, called — what it throws becomes the failure of the step. */
  private async act(
    holder: Holder,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    resume: StepSession | null,
  ): Promise<ActionOutcome> {
    const handler = this.actions.handlerOf(step.action);
    if (handler === null) {
      return {
        kind: 'failed',
        error: { kind: 'definitionChanged', params: { action: step.action } },
      };
    }
    this.events.acting(holder.run, step.name, step.action);
    const outcome = await this.guarded(() =>
      handler.start(this.contextOf(holder, definition, step, entry, resume)),
    );
    this.events.acted(holder.run, step.name, outcome.kind);
    return outcome;
  }

  /** What a handler comes to — a throw, before or after its first `await`, is its failure. */
  private async guarded(call: () => Promise<ActionOutcome>): Promise<ActionOutcome> {
    try {
      return await call();
    } catch (error) {
      return this.thrown(error);
    }
  }

  private thrown(error: unknown): ActionOutcome {
    if (error instanceof RunLimitReachedError) {
      return {
        kind: 'failed',
        error: { kind: 'limitExceeded', params: { limit: 'maxSessions', max: error.limit } },
      };
    }
    return { kind: 'failed', error: { kind: 'sessionFailed', params: { cause: nameOf(error) } } };
  }

  private contextOf(
    holder: Holder,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    resume: StepSession | null,
  ): ActionContext {
    return {
      run: holder.run,
      definition,
      step,
      seq: entry.seq,
      attempt: entry.attempt,
      visit: entry.visit,
      item: entry.item?.index ?? null,
      scope: scopeOf(holder.run, definition, this.clock.now(), [], step.name),
      resume,
      claimSession: () => this.claimSession(holder),
    };
  }

  /** One more session of the run's `maxSessions`, counted before it is opened (S-106). */
  private async claimSession(holder: Holder): Promise<void> {
    const run = holder.run;
    const max = Number(run.limits['maxSessions']);
    if (run.sessions >= max) {
      throw new RunLimitReachedError(max);
    }
    const after = await this.runs.transition(run.id, run.rowVersion, {
      sessions: run.sessions + 1,
    });
    if (after === null) {
      throw new Error(`run ${run.id} moved while its step was acting`);
    }
    holder.run = after;
  }

  /** What the step came to, written: an output and the next step, a wait, or a failure. */
  private async settle(
    read: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    outcome: ActionOutcome,
  ): Promise<boolean> {
    const run = await this.keepNotes(read, definition, step, outcome);
    if (run === null) {
      return false;
    }
    if (outcome.kind === 'enter') {
      return this.loops.enter(run, definition, step, entry, outcome.loop);
    }
    if (outcome.kind === 'stop') {
      return this.stopped(run, definition, entry, outcome.output);
    }
    const session = outcome.session ?? entry.session;
    if (outcome.kind === 'failed') {
      const output = outcome.output ?? entry.output;
      const failing = { ...entry, session, output };
      return this.failStep(
        run,
        definition,
        step,
        failing,
        outcome.error,
        outcome.escalate === true,
      );
    }
    if (outcome.kind === 'waiting') {
      return this.wait(run, definition, step, entry, outcome, session);
    }
    const raised =
      outcome.limits === undefined
        ? run
        : await this.write(run, definition, 'limitsRaised', {
            limits: { ...run.limits, ...outcome.limits },
          });
    if (raised === null) {
      return false;
    }
    return this.succeeded(
      raised,
      definition,
      step,
      { ...entry, session },
      outcome.output,
      outcome.skipped,
    );
  }

  /**
   * [entry] succeeded with [output] — or had nothing to do, `skipped` (plan 35, S-65): the run goes
   * where its `next` says.
   */
  private succeeded(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    output: Readonly<Record<string, unknown>> | null,
    skipped = false,
  ): Promise<boolean> {
    const done: RunStepRecord = {
      ...entry,
      status: assertStepMove(entry.status, skipped ? 'skipped' : 'succeeded'),
      finishedAt: this.clock.now(),
      output,
    };
    this.cancel(stepKey(run.id, entry.seq));
    const { target } = nextOf(
      step,
      scopeOf(run, definition, this.clock.now(), [done], step.name),
      this.matcher,
    );
    return this.follow(
      run,
      definition,
      target,
      [done],
      'stepSucceeded',
      step,
      handoffOf(run, definition, step, done),
    );
  }

  /**
   * What a step leaves beside its entry, written before it settles (plan 34, B-12): its logs, and the
   * verification of its batch. The run as it is after — or `null` when another writer moved it.
   */
  private async keepNotes(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    outcome: ActionOutcome,
  ): Promise<StoredRun | null> {
    const logs = 'logs' in outcome ? (outcome.logs ?? []) : [];
    const output = 'output' in outcome ? outcome.output : null;
    const verification = output?.['verification'];
    const item =
      typeof verification === 'object' && verification !== null
        ? itemAt(run, definition, step.name)
        : null;
    if (logs.length === 0 && item === null) {
      return run;
    }
    return this.write(run, definition, 'notesKept', {
      logs,
      items:
        item === null
          ? []
          : [{ ...item, verification: verification as Readonly<Record<string, unknown>> }],
    });
  }

  /** A person said no to the run going on (plan 34, S-35): the step is done, and the run `stopped`. */
  private async stopped(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    output: Readonly<Record<string, unknown>> | null,
  ): Promise<boolean> {
    const now = this.clock.now();
    this.cancel(stepKey(run.id, entry.seq));
    await this.write(run, definition, 'stoppedByAnswer', {
      status: 'stopped',
      steps: [
        { ...entry, status: assertStepMove(entry.status, 'succeeded'), finishedAt: now, output },
      ],
      position: null,
      finishedAt: now,
      wait: null,
    });
    return false;
  }

  private async wait(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    outcome: Extract<ActionOutcome, { kind: 'waiting' }>,
    session: StepSession | null,
  ): Promise<boolean> {
    const waiting = waitingEntry(entry, outcome, session);
    const wakeAt = outcome.wait.wakeAt ?? null;
    const parked = outcome.output?.['parked'] as { interaction?: PendingInteraction } | undefined;
    const after = await this.write(run, definition, 'stepWaiting', {
      status: 'waiting',
      steps: [waiting],
      items: this.parkedItems(run, definition, step, entry, outcome),
      wait: {
        kind: outcome.wait.kind,
        reference: outcome.wait.reference,
        until: waitUntil(step, entry, outcome, parked !== undefined, this.clock.now()),
      },
      ...(outcome.decision === undefined ? {} : { decision: outcome.decision }),
    });
    if (after === null) {
      return false;
    }
    if (wakeAt !== null) {
      this.armWake(after, entry.seq, wakeAt);
    }
    // Parked with `blocks: item`: the batches that do not wait for it go on (B-25, S-153).
    const loop = loopOf(definition, step.name);
    const goesOn = parked !== undefined && parked.interaction?.blocksRun !== true;
    return goesOn && loop !== null ? this.loops.pastParked(after, definition, loop) : false;
  }

  /**
   * The batch of a step that parks, `blocked`; of one whose conversation reopened, at work again
   * (plan 34, B-24).
   */
  private parkedItems(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    outcome: Extract<ActionOutcome, { kind: 'waiting' }>,
  ): readonly RunItemRecord[] {
    const item = entry.item === null ? null : batchAtEntry(run, definition, step, entry);
    if (item === null) {
      return [];
    }
    if (outcome.output?.['parked'] !== undefined) {
      return [movedItem(item, 'blocked', this.clock.now())];
    }
    const reopened = entry.output?.['parked'] !== undefined && item.status === 'blocked';
    return reopened ? [movedItem(item, 'running', this.clock.now())] : [];
  }

  /**
   * A parked batch goes on (plan 34, B-25): the run waits again for its decision, at its step — and,
   * with the answer that came while another batch ran, wakes with it at once, after this.
   */
  private async resumeParked(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    answer: Readonly<Record<string, unknown>> | null,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
  ): Promise<boolean> {
    const link = [...run.decisions].reverse().find((decision) => decision.stepSeq === entry.seq);
    const reference = link?.decisionId ?? null;
    const now = this.clock.now();
    const after = await this.write(run, definition, 'parkedResumed', {
      status: 'waiting',
      steps,
      items,
      position: positionOf(
        entry.step,
        entry.seq,
        entry.attempt,
        now,
        null,
        entry.item?.index ?? null,
      ),
      wait: { kind: 'decision', reference, until: null },
    });
    if (after !== null && answer !== null) {
      this.unattended(
        run.id,
        this.wake(run.id, { kind: 'decision', reference, data: answer }).then(() => undefined),
      );
    }
    return false;
  }

  /**
   * The answer to a batch parked while another runs (plan 34, B-25): kept on its step, for when the
   * batch in course ends.
   *
   * @returns whether a parked batch took it
   */
  answerParked(
    runId: string,
    decisionId: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<boolean> {
    return this.exclusive(runId, async () => {
      const loaded = await this.loaded(runId);
      const link = loaded?.run.decisions.find((decision) => decision.decisionId === decisionId);
      const entry = link === undefined ? null : entryAt((loaded as Loaded).run, link.stepSeq);
      const parked = entry?.output?.['parked'] as Record<string, unknown> | undefined;
      if (loaded === null || entry === null || entry.status !== 'waiting' || parked === undefined) {
        return false;
      }
      const kept = { ...entry, output: { ...entry.output, parked: { ...parked, answer: data } } };
      return (
        (await this.write(loaded.run, loaded.definition, 'parkedAnswered', { steps: [kept] })) !==
        null
      );
    });
  }

  /**
   * The look a waiting step takes by itself at [at] (S-143): the end of a time, the next look at a
   * condition — armed again after a restart (S-107).
   */
  armWake(run: StoredRun, seq: number, at: Date): void {
    const wait = run.wait;
    if (wait === null) {
      return;
    }
    const fact: WaitFact = { kind: wait.kind, reference: wait.reference, data: {} };
    this.arm(wakeKey(run.id, seq), at.getTime() - this.clock.now().getTime(), () => {
      this.unattended(run.id, this.wake(run.id, fact));
    });
  }

  /**
   * A slot of the installation opened (S-132, S-254): every run waiting for one tries again, in turn —
   * the one that gets it goes on, the others wait again.
   */
  async capacityFreed(): Promise<void> {
    for (const runId of await this.runs.waitingFor('capacity')) {
      await this.wake(runId, { kind: 'capacity', reference: null, data: {} });
    }
  }

  /** A failure, through `onError` (S-94): the run fails with the error open, or goes on with it closed. */
  private failStep(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    draft: RunErrorDraft,
    escalate = false,
  ): Promise<boolean> {
    this.cancel(stepKey(run.id, entry.seq));
    const error = runError(draft, this.remediationContext(step, entry.session, definition));
    const failed: RunStepRecord = {
      ...entry,
      status: assertStepMove(entry.status, 'failed'),
      finishedAt: this.clock.now(),
      error: { ...error },
    };
    if (escalate) {
      // No progress in a batch that has a diagnosis: diagnosed first, then asked (S-79, D-95).
      const diagnosis = draft.kind === 'noProgress' ? diagnosisBefore(definition, step.name) : null;
      if (diagnosis !== null) {
        const closed = { ...failed, error: { ...closedError(error) } };
        const target = { kind: 'step', step: diagnosis } as const;
        return this.follow(run, definition, target, [closed], 'stepDiagnosedFirst', step);
      }
      return this.failRun(run, definition, failed, 'stepEscalated');
    }
    const decision = fallbackOf(
      step.onError,
      () =>
        nextOf(step, scopeOf(run, definition, this.clock.now(), [failed], step.name), this.matcher)
          .target,
    );
    if (decision.kind === 'go') {
      const closed = { ...failed, error: { ...closedError(error) } };
      return this.follow(run, definition, decision.target, [closed], 'stepFailedOnward', step);
    }
    return this.failRun(run, definition, failed, 'stepFailed');
  }

  /** The visits of [step] are used up (S-92, S-93): `onExhausted`, or `limitExceeded`. */
  private exhausted(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    position: RunPosition,
  ): Promise<boolean> {
    const decision = fallbackOf(
      step.onExhausted,
      () =>
        nextOf(step, scopeOf(run, definition, this.clock.now(), [], step.name), this.matcher)
          .target,
    );
    if (decision.kind === 'go') {
      return this.follow(run, definition, decision.target, [], 'visitsExhausted', step);
    }
    const now = this.clock.now();
    const error = runError(
      { kind: 'limitExceeded', params: { limit: 'maxVisits', max: maxVisitsOf(run, step) } },
      this.remediationContext(step, null, definition),
    );
    const entry: RunStepRecord = {
      ...this.freshEntry(step, position, maxVisitsOf(run, step) + 1),
      status: 'failed',
      startedAt: now,
      finishedAt: now,
      error: { ...error },
    };
    return this.failRun(run, definition, entry, 'visitsExhausted');
  }

  /**
   * Where [target] takes the run after [from]: another step, the end, or the failure the flow names
   * (S-89, S-90). Inside a loop (plan 34), the end of the sub-flow is the end of the batch, and its
   * failure the batch's.
   */
  private async follow(
    run: StoredRun,
    definition: WorkflowDefinition,
    target: StepTarget,
    steps: readonly RunStepRecord[],
    reason: string,
    from: WorkflowStep | null = null,
    items: readonly RunItemRecord[] = [],
  ): Promise<boolean> {
    const loop = from === null ? null : loopOf(definition, from.name);
    if (loop !== null && target.kind !== 'step') {
      return target.kind === 'end'
        ? this.loops.itemEnded(run, definition, loop, steps, items, 'done')
        : this.loops.itemFailed(run, definition, loop, { target }, steps, items, reason);
    }
    if (target.kind === 'step') {
      return this.goTo(run, definition, target.step, steps, reason, loop, items);
    }
    if (target.kind === 'end') {
      await this.committedAtEnd(run, definition);
    }
    const now = this.clock.now();
    const ending: RunTransition =
      target.kind === 'end'
        ? { status: 'succeeded', summary: null }
        : { status: 'failed', summary: target.reason };
    await this.write(run, definition, reason, {
      ...ending,
      steps,
      items,
      position: null,
      finishedAt: now,
      wait: null,
    });
    return false;
  }

  /** The run goes on at [step] — for the batch of [loop] in course, inside one. */
  private async goTo(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: string,
    steps: readonly RunStepRecord[],
    reason: string,
    loop: WorkflowStep | null,
    items: readonly RunItemRecord[],
  ): Promise<boolean> {
    const now = this.clock.now();
    const item = loop === null ? null : itemAt(run, definition, step);
    const position = positionOf(step, nextSeq(run, steps), 1, now, null, item?.index ?? null);
    const after = await this.write(run, definition, reason, {
      steps,
      items,
      wait: null,
      ...heldAt(holdOf(run), position, now),
    });
    return after?.status === 'running';
  }

  /**
   * The run fails at [entry], with its error open for a remediation — or, inside a loop (plan 34), the
   * batch does, and `onItemFailure` says what that does to the run.
   */
  private failRun(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    reason: string,
  ): Promise<boolean> {
    const loop = loopOf(definition, entry.step);
    return loop === null
      ? this.failRunNow(run, definition, entry, reason, [])
      : this.loops.itemFailed(run, definition, loop, { entry }, [], [], reason);
  }

  /** The run fails at [entry], with its error open for a remediation. The position stays where it failed. */
  private async failRunNow(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    reason: string,
    items: readonly RunItemRecord[],
  ): Promise<boolean> {
    await this.write(run, definition, reason, {
      status: 'failed',
      steps: [entry],
      items,
      finishedAt: this.clock.now(),
      wait: null,
    });
    return false;
  }

  /**
   * The fact a waiting run waited for (S-99): the step that waits gets it, and the run goes on. A
   * fact for nothing waiting, or that a deadline already beat, changes nothing (S-101).
   *
   * @returns whether it woke the run
   */
  /**
   * How long the session [sessionId] of [runId] holds a person's question before it parks — the
   * `holdFor` of its step, or the installation's (plan 34, D-27); `null` when the run does not wait
   * for that session's turn.
   */
  holdForAt(runId: string, sessionId: string): Promise<number | null> {
    // In the run's line: a session asks as soon as it is prompted, before its step wrote the wait.
    return this.exclusive(runId, async () => {
      const loaded = await this.loaded(runId);
      const at = loaded === null ? null : turnOf(loaded, sessionId);
      if (at === null) {
        return null;
      }
      const said = at.step.fields['holdFor'];
      const parsed = said === undefined ? null : parseDuration(String(said));
      return parsed ?? this.installation.ceilings.holdForMs;
    });
  }

  /**
   * The session [sessionId] of [runId] parks (plan 34, B-24, S-145): its step's handler closes it and
   * asks again, as a decision, what it waited for — when the run still waits for its turn and
   * [stillAsked] says nobody answered in between (S-146).
   *
   * @returns whether it parked
   */
  park(
    runId: string,
    sessionId: string,
    interaction: PendingInteraction,
    stillAsked: () => boolean,
  ): Promise<boolean> {
    return this.exclusive(runId, async () => {
      const loaded = await this.loaded(runId);
      const at = loaded === null ? null : turnOf(loaded, sessionId);
      const handler = at === null ? undefined : this.actions.handlerOf(at.step.action);
      const parking = handler?.park;
      if (loaded === null || at === null || parking === undefined || !stillAsked()) {
        return false;
      }
      const { run, definition } = loaded;
      const holder: Holder = { run };
      const context = this.contextOf(holder, definition, at.step, at.entry, null);
      const outcome = await this.guarded(() => parking.call(handler, context, interaction));
      if (await this.settle(run, definition, at.step, at.entry, outcome)) {
        await this.drive(runId);
      }
      return true;
    });
  }

  /**
   * Whether the step in course of [loaded] is `running` and its action asks to be acted on again after
   * a restart (plan 37, D-16) — what the boot recovery asks before it interrupts it.
   */
  redoable(loaded: Loaded): boolean {
    const at = stepAtPosition(loaded);
    return (
      at !== null &&
      at.entry.status === 'running' &&
      this.actions.handlerOf(at.step.action)?.redoAfterRestart === true
    );
  }

  /**
   * The step in course of [runId] acted on again, in the line of the run — and the run on from there
   * (plan 37, D-16). Not awaited by whoever asks: the boot goes on while a mail is resent.
   */
  redoLater(runId: string): void {
    this.unattended(
      runId,
      this.exclusive(runId, async () => {
        const loaded = await this.loaded(runId);
        if (loaded === null || !this.redoable(loaded)) {
          return;
        }
        const { run, definition } = loaded;
        const at = stepAtPosition(loaded) as NonNullable<ReturnType<typeof stepAtPosition>>;
        this.armRunDeadline(run);
        this.armStepDeadline(run, at.step, at.entry);
        const holder: Holder = { run };
        const outcome = await this.act(holder, definition, at.step, at.entry, null);
        if (await this.settle(holder.run, definition, at.step, at.entry, outcome)) {
          await this.drive(runId);
        }
      }),
    );
  }

  wake(runId: string, fact: WaitFact): Promise<boolean> {
    return this.exclusive(runId, async () => {
      const loaded = await this.loaded(runId);
      const at = loaded === null || !waitsFor(loaded.run, fact) ? null : stepAtPosition(loaded);
      if (loaded === null || at === null) {
        return false;
      }
      const { run, definition } = loaded;
      const outcome = await this.resumed(run, definition, at.step, at.entry, fact);
      if (await this.settle(run, definition, at.step, at.entry, outcome)) {
        await this.drive(runId);
      }
      return true;
    });
  }

  private async resumed(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: WorkflowStep,
    entry: RunStepRecord,
    fact: WaitFact,
  ): Promise<ActionOutcome> {
    if (run.wait?.kind === 'turn' && fact.kind === 'close') {
      return {
        kind: 'failed',
        error: {
          kind: 'sessionFailed',
          params: { cause: String(fact.data['reason'] ?? 'closed') },
        },
      };
    }
    const handler = this.actions.handlerOf(step.action);
    if (handler?.resume === undefined) {
      return { kind: 'succeeded', output: { ...fact.data } };
    }
    const resume = handler.resume;
    const holder: Holder = { run };
    // Called on its handler: a class keeps its collaborators on `this`.
    return this.guarded(() =>
      resume.call(handler, this.contextOf(holder, definition, step, entry, null), fact),
    );
  }

  /**
   * The cost of a turn of one of the run's sessions (§8.6; S-102…S-104): added to the run and to the
   * step that opened the session; 80 % of `maxCostUsd` is said once, 100 % stops the session and fails
   * the run with `limitExceeded` — what was done stays.
   */
  recordCost(runId: string, sessionId: string, amount: string): Promise<void> {
    return this.exclusive(runId, () => this.addCost(runId, sessionId, amount));
  }

  private async addCost(runId: string, sessionId: string, amount: string): Promise<void> {
    const loaded = await this.loaded(runId);
    if (loaded === null) {
      return;
    }
    const { run, definition } = loaded;
    const entry = [...run.steps].reverse().find((candidate) => candidate.session?.id === sessionId);
    const total = addCost(run.costAmount, amount);
    const after = await this.write(run, definition, 'cost', {
      costAmount: total,
      steps: entry === undefined ? [] : [{ ...entry, cost: addCost(entry.cost, amount) }],
    });
    const limit = runLimit(run, 'maxCostUsd');
    if (after === null || limit === null) {
      return;
    }
    if (!reached(run.costAmount, limit, 0.8) && reached(total, limit, 0.8)) {
      this.notify(after, definition, 'budget80');
    }
    if (isRunActive(after.status) && reached(total, limit, 1)) {
      await this.haltCurrent(after, definition, 'failed', {
        kind: 'limitExceeded',
        params: { limit: 'maxCostUsd', max: limit },
      });
    }
  }

  /**
   * Stops the run where it is — a ceiling passed, or the backend restarted (B-21, B-22): the step in
   * course fails with [draft] open, its session is interrupted, and the run goes to [status].
   */
  async haltCurrent(
    run: StoredRun,
    definition: WorkflowDefinition,
    status: 'failed' | 'interrupted',
    draft: RunErrorDraft,
  ): Promise<StoredRun | null> {
    const { step, entry, active } = this.current(run, definition);
    if (active && entry.session !== null && status === 'failed') {
      await this.sessions.interrupt(entry.session.id);
    }
    this.cancel(stepKey(run.id, entry.seq));
    const now = this.clock.now();
    const error = runError(draft, this.remediationContext(step, entry.session, definition));
    return this.write(run, definition, `halted:${draft.kind}`, {
      status,
      steps: [{ ...entry, status: 'failed', finishedAt: now, error: { ...error } }],
      finishedAt: status === 'failed' ? now : null,
      position: positionOf(step.name, entry.seq, entry.attempt, now),
      wait: null,
    });
  }

  /** The step in course of [run] and its entry — a new one when nothing is in course. */
  private current(
    run: StoredRun,
    definition: WorkflowDefinition,
  ): { step: WorkflowStep; entry: RunStepRecord; active: boolean } {
    const position = positionIn(run) ?? {
      step: definition.entry,
      seq: nextSeq(run),
      attempt: 1,
      resumeFrom: null,
      guidance: null,
      ignored: null,
    };
    const found = entryAt(run, position.seq);
    const step = stepNamed(definition, found?.step ?? position.step);
    if (found !== null && isInCourse(found)) {
      return { step, entry: found, active: true };
    }
    const at = found === null ? position : { ...position, seq: nextSeq(run) };
    return { step, entry: this.freshEntry(step, at, visitOf(run, step.name, 1)), active: false };
  }

  /**
   * Writes [change] over [run] as it was read — the state checked against the table first — and says
   * so. `null` when another writer moved the run in between: the caller reads it again (S-56).
   */
  async write(
    run: StoredRun,
    definition: WorkflowDefinition,
    reason: string,
    change: RunTransition,
  ): Promise<StoredRun | null> {
    if (change.status !== undefined) {
      assertRunMove(run.status, change.status);
    }
    const after = await this.runs.transition(run.id, run.rowVersion, change);
    if (after === null) {
      return null;
    }
    this.events.transitioned(after, run.status, reason, {
      steps: (change.steps ?? []).map((entry) => entry.seq),
      remediation: change.remediation !== undefined,
      items: (change.items ?? []).map((item) => ({ loopSeq: item.loopSeq, index: item.index })),
    });
    if (after.status !== run.status) {
      this.reached(run, after, definition);
    }
    return after;
  }

  /** What reaching a state says: the end once on the bus (S-122), and the notice the workflow asked for. */
  private reached(before: StoredRun, after: StoredRun, definition: WorkflowDefinition): void {
    const settled = SETTLED_RUN_STATUSES.includes(after.status);
    if (settled && !SETTLED_RUN_STATUSES.includes(before.status)) {
      this.cancelRun(after.id);
      this.events.finished(after);
      this.startNext(after.workflowId);
    }
    const notice = NOTICE_OF[after.status];
    if (notice !== undefined) {
      this.notify(after, definition, notice);
    }
  }

  /** The run of the queue of [workflowId] that waited longest, started — one ended. */
  private startNext(workflowId: string | null): void {
    if (workflowId === null) {
      return;
    }
    this.runs
      .oldestQueued(workflowId)
      .then((next) => {
        if (next !== null) {
          this.kick(next);
        }
      })
      .catch((error: unknown) => {
        this.events.crashed(workflowId, error);
      });
  }

  notify(
    run: StoredRun,
    definition: WorkflowDefinition,
    kind: RunNoticeKind,
    item?: RunItemRecord,
  ): void {
    if (!definition.notifyOn.includes(kind)) {
      return;
    }
    this.events.notice({
      kind,
      runId: run.id,
      userId: run.userId,
      workflowName: run.workflowName,
      steps: run.steps.length,
      // Only a label a person wrote goes in a push (D-07).
      ...(item === undefined
        ? {}
        : { item: { index: item.index, label: item.labelOrigin === 'user' ? item.label : null } }),
    });
  }

  /** What an error of [step] offers (§11.3): the default of its kind, narrowed by the step and the engine. */
  remediationContext(
    step: WorkflowStep,
    session: StepSession | null,
    definition: WorkflowDefinition,
  ): RemediationContext {
    const conversation = session?.conversation ?? null;
    return {
      available: this.available,
      allowed: step.remediations,
      canResume: conversation !== null && this.sessions.canResume(conversation.engine),
      // A step outside every loop has no batch to skip (D-98).
      inBatch: loopOf(definition, step.name) !== null,
    };
  }

  /** The deadline of the whole run (S-105), from its start — armed again after a restart (S-107). */
  armRunDeadline(run: StoredRun): void {
    const timeoutMs = runLimit(run, 'timeoutMs');
    if (run.startedAt === null || timeoutMs === null) {
      return;
    }
    const remaining = run.startedAt.getTime() + timeoutMs - this.clock.now().getTime();
    this.arm(runKey(run.id), remaining, () => {
      this.unattended(run.id, this.runDeadline(run.id));
    });
  }

  private runDeadline(runId: string): Promise<void> {
    return this.exclusive(runId, async () => {
      const loaded = await this.loaded(runId);
      const run = loaded?.run;
      if (
        loaded === null ||
        run === undefined ||
        !isRunActive(run.status) ||
        run.startedAt === null
      ) {
        return;
      }
      const timeoutMs = runLimit(run, 'timeoutMs');
      // Raised or taken away since the timer was armed.
      if (timeoutMs === null) {
        return;
      }
      if (this.clock.now().getTime() - run.startedAt.getTime() < timeoutMs) {
        this.armRunDeadline(run);
        return;
      }
      await this.haltCurrent(run, loaded.definition, 'failed', {
        kind: 'limitExceeded',
        params: { limit: 'timeout', max: timeoutMs },
      });
    });
  }

  /** The deadline of a step (S-100), from when it started — armed again after a restart (S-107). */
  armStepDeadline(run: StoredRun, step: WorkflowStep, entry: RunStepRecord): void {
    if (step.timeoutMs === null) {
      return;
    }
    const started = (entry.startedAt ?? this.clock.now()).getTime();
    const remaining = started + step.timeoutMs - this.clock.now().getTime();
    this.arm(stepKey(run.id, entry.seq), remaining, () => {
      this.unattended(run.id, this.stepDeadline(run.id, entry.seq));
    });
  }

  private stepDeadline(runId: string, seq: number): Promise<void> {
    return this.exclusive(runId, async () => {
      const loaded = await this.loaded(runId);
      const at = loaded === null ? null : stepAt(loaded, seq);
      if (loaded === null || at === null || !isInCourse(at.entry)) {
        return;
      }
      if (at.entry.session !== null) {
        await this.sessions.interrupt(at.entry.session.id);
      }
      const draft: RunErrorDraft = { kind: 'timeout', params: { timeout: at.step.timeoutMs ?? 0 } };
      if (await this.failStep(loaded.run, loaded.definition, at.step, at.entry, draft)) {
        await this.drive(runId);
      }
    });
  }

  private get matcher() {
    return this.installation.matcher;
  }

  private arm(key: string, delayMs: number, task: () => void): void {
    this.cancel(key);
    const cancel = this.scheduler.after(Math.max(0, delayMs), () => {
      this.timers.delete(key);
      task();
    });
    this.timers.set(key, cancel);
  }

  private cancel(key: string): void {
    this.timers.get(key)?.();
    this.timers.delete(key);
  }

  /** Every deadline of [runId] — it ended. */
  private cancelRun(runId: string): void {
    for (const key of [...this.timers.keys()]) {
      if (key.startsWith(`${runId}:`)) {
        this.cancel(key);
      }
    }
  }

  /** How many deadlines are armed — for a test, and the diagnostic. */
  get armed(): number {
    return this.timers.size;
  }
}

/** Whether [run] waits for [fact]: what it names, of the same kind — or the close of the session a turn was due from. */
function waitsFor(run: StoredRun, fact: WaitFact): boolean {
  const wait = run.wait;
  if (run.status !== 'waiting' || wait === null || wait.reference !== fact.reference) {
    return false;
  }
  return wait.kind === fact.kind || (wait.kind === 'turn' && fact.kind === 'close');
}

/** A run with the definition of its version. */
interface Loaded {
  readonly run: StoredRun;
  readonly definition: WorkflowDefinition;
}

/** The entry at [seq] and the step it ran — `null` when either is not there. */
export function stepAt(
  loaded: Loaded,
  seq: number,
): { readonly entry: RunStepRecord; readonly step: WorkflowStep } | null {
  const entry = entryAt(loaded.run, seq);
  const step = entry === null ? undefined : stepOf(loaded.definition, entry.step);
  return entry === null || step === undefined ? null : { entry, step };
}

/** The entry at the run's position and its step. */
/**
 * When a wait ends by itself: a time waited for, at its end; a session that parked waits for a person
 * with no deadline of its own (plan 34, D-25); any other wait, at the step's deadline.
 */
function waitUntil(
  step: WorkflowStep,
  entry: RunStepRecord,
  outcome: Extract<ActionOutcome, { kind: 'waiting' }>,
  parking: boolean,
  now: Date,
): Date | null {
  if (outcome.wait.kind === 'time') {
    return outcome.wait.wakeAt ?? null;
  }
  if (parking || step.timeoutMs === null) {
    return null;
  }
  return new Date((entry.startedAt ?? now).getTime() + step.timeoutMs);
}

/** The step of [loaded] waiting for the turn of [sessionId], when that is what it waits for. */
function turnOf(
  loaded: Loaded,
  sessionId: string,
): { readonly entry: RunStepRecord; readonly step: WorkflowStep } | null {
  const wait = loaded.run.wait;
  return wait?.kind === 'turn' && wait.reference === sessionId ? stepAtPosition(loaded) : null;
}

/** The batch [entry] ran for — its loop's, by the entry's place. */
function batchAtEntry(
  run: StoredRun,
  definition: WorkflowDefinition,
  step: WorkflowStep,
  entry: RunStepRecord,
): RunItemRecord | null {
  const loop = loopOf(definition, step.name);
  const index = entry.item?.index;
  return loop === null || index === undefined
    ? null
    : ([...run.items].reverse().find((item) => item.loop === loop.name && item.index === index) ??
        null);
}

/** [entry] waiting for what [outcome] says, with the session, the prompt and what it keeps. */
function waitingEntry(
  entry: RunStepRecord,
  outcome: Extract<ActionOutcome, { kind: 'waiting' }>,
  session: StepSession | null,
): RunStepRecord {
  return {
    ...entry,
    status: entry.status === 'waiting' ? 'waiting' : assertStepMove(entry.status, 'waiting'),
    session,
    prompt: outcome.prompt ?? entry.prompt,
    output: outcome.output ?? entry.output,
    waitingFor: outcome.wait.kind,
  };
}

export function stepAtPosition(
  loaded: Loaded,
): { readonly entry: RunStepRecord; readonly step: WorkflowStep } | null {
  const position = positionIn(loaded.run);
  return position === null ? null : stepAt(loaded, position.seq);
}

/** Whether an entry is still in course — acting, or waiting. */
function isInCourse(entry: RunStepRecord): boolean {
  return entry.status === 'running' || entry.status === 'waiting';
}

/** The step called [name], or the first one — a position always names one of the version's. */
function stepNamed(definition: WorkflowDefinition, name: string): WorkflowStep {
  return (stepOf(definition, name) ?? definition.steps.get(definition.entry)) as WorkflowStep;
}

function runKey(runId: string): string {
  return `${runId}:run`;
}

function stepKey(runId: string, seq: number): string {
  return `${runId}:step:${String(seq)}`;
}

function wakeKey(runId: string, seq: number): string {
  return `${runId}:wake:${String(seq)}`;
}

/** The batch [step] runs for, with the note [done] left — when the step's output is a handoff. */
function handoffOf(
  run: StoredRun,
  definition: WorkflowDefinition,
  step: WorkflowStep,
  done: RunStepRecord,
): readonly RunItemRecord[] {
  const handoff = handoffIn(done.output);
  const item = handoff === null ? null : itemAt(run, definition, step.name);
  return item === null ? [] : [{ ...item, handoff }];
}
