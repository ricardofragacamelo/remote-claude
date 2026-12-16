import {
  WorkflowActionRegistry,
  WorkflowBootRecovery,
  WorkflowRunExecutor,
  WorkflowRunRemediations,
} from '@application/workflow';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  RunEvents,
  RunNotice,
  RunSessions,
  StoredRun,
  WaitFact,
  WorkflowTrailEntry,
} from '@application/workflow';
import type { RunStatus } from '@domain/workflow';
import type { FixedClock } from '../fakes/fixed-clock';
import { WORKFLOW_OWNER } from '../builders/workflow.builder';
import { triggerHarness } from './trigger-harness';
import { CEILINGS } from './workflows';

/** What a scripted step does on its [call]-th start. */
export type Script = (
  context: ActionContext,
  call: number,
) => ActionOutcome | Promise<ActionOutcome>;

/** An action whose outcome a test writes, by the name of the step. */
export class ScriptedAction implements ActionHandler {
  readonly starts: ActionContext[] = [];
  readonly resumes: { context: ActionContext; fact: WaitFact }[] = [];
  private readonly scripts = new Map<string, Script>();
  resumeWith: ((context: ActionContext, fact: WaitFact) => ActionOutcome) | null = null;

  constructor(readonly action: string) {}

  on(step: string, script: Script): this {
    this.scripts.set(step, script);
    return this;
  }

  start(context: ActionContext): Promise<ActionOutcome> {
    this.starts.push(context);
    const calls = this.starts.filter((done) => done.step.name === context.step.name).length;
    const script = this.scripts.get(context.step.name);
    return Promise.resolve(
      script === undefined
        ? { kind: 'succeeded', output: { step: context.step.name } }
        : script(context, calls),
    );
  }

  get resume(): ActionHandler['resume'] {
    const resumeWith = this.resumeWith;
    if (resumeWith === null) {
      return undefined;
    }
    return (context, fact) => {
      this.resumes.push({ context, fact });
      return Promise.resolve(resumeWith(context, fact));
    };
  }

  /** How many times [step] was started. */
  count(step: string): number {
    return this.starts.filter((context) => context.step.name === step).length;
  }
}

/** A scheduler on the test's clock: moving the clock runs what fell due, at that instant. */
export class ClockScheduler {
  private tasks: { at: number; task: () => void }[] = [];

  constructor(private readonly clock: FixedClock) {}

  after(delayMs: number, task: () => void): () => void {
    const entry = { at: this.clock.now().getTime() + Math.max(0, delayMs), task };
    this.tasks.push(entry);
    return () => {
      this.tasks = this.tasks.filter((candidate) => candidate !== entry);
    };
  }

  /** Moves the clock by [ms] and runs what fell due, then lets the work they started settle. */
  async advance(ms: number): Promise<void> {
    this.clock.advance(ms);
    const now = this.clock.now().getTime();
    const due = this.tasks.filter((entry) => entry.at <= now);
    this.tasks = this.tasks.filter((entry) => entry.at > now);
    for (const entry of due) {
      entry.task();
    }
    await settle();
  }

  get pending(): number {
    return this.tasks.length;
  }
}

/** Lets every promise already queued run, a few rounds deep. */
export async function settle(): Promise<void> {
  for (let round = 0; round < 50; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** What the engine said, recorded. */
export class RecordedRunEvents implements RunEvents {
  readonly moves: { runId: string; from: RunStatus; to: RunStatus; reason: string }[] = [];
  readonly acts: { step: string; action: string; outcome: string | null }[] = [];
  readonly ended: StoredRun[] = [];
  readonly notices: RunNotice[] = [];
  readonly crashes: unknown[] = [];

  transitioned(run: StoredRun, from: RunStatus, reason: string): void {
    this.moves.push({ runId: run.id, from, to: run.status, reason });
  }

  acting(_run: StoredRun, step: string, action: string): void {
    this.acts.push({ step, action, outcome: null });
  }

  acted(_run: StoredRun, step: string, outcome: string): void {
    this.acts.push({ step, action: '', outcome });
  }

  finished(run: StoredRun): void {
    this.ended.push(run);
  }

  notice(notice: RunNotice): void {
    this.notices.push(notice);
  }

  crashed(_runId: string, error: unknown): void {
    this.crashes.push(error);
  }
}

/** The sessions of the runs, as a test sees them: what was interrupted, and which engines resume. */
export class FakeRunSessions implements RunSessions {
  readonly interrupted: string[] = [];
  resumable = new Set<string>(['claude']);

  interrupt(sessionId: string): Promise<void> {
    this.interrupted.push(sessionId);
    return Promise.resolve();
  }

  canResume(engine: string): boolean {
    return this.resumable.has(engine);
  }
}

/** The engine over memory: the triggers of F3, an executor with scripted actions, and its clock. */
export function engineHarness(options: { ceilings?: typeof CEILINGS } = {}) {
  const base = triggerHarness(options);
  const scheduler = new ClockScheduler(base.clock);
  const events = new RecordedRunEvents();
  const sessions = new FakeRunSessions();
  const trail: WorkflowTrailEntry[] = [];
  const actions = {
    notify: new ScriptedAction('notify'),
    prompt: new ScriptedAction('session.prompt'),
  };
  const registry = new WorkflowActionRegistry([actions.notify, actions.prompt]);
  const executor = new WorkflowRunExecutor(
    base.runs,
    base.workflows,
    registry,
    base.installation,
    sessions,
    events,
    base.clock,
    scheduler,
  );
  const remediations = new WorkflowRunRemediations(
    base.runs,
    executor,
    base.ids,
    base.clock,
    options.ceilings ?? CEILINGS,
    { record: (entry) => Promise.resolve(void trail.push(entry)) },
  );
  const recovery = new WorkflowBootRecovery(base.runs, executor, base.clock);

  /** A workflow of [text] turned on and run by hand, taken as far as it goes. */
  async function run(text: string, inputs: Record<string, unknown> = {}): Promise<string> {
    const workflowId = await base.active(text);
    const started = await base.manual.start(workflowId, WORKFLOW_OWNER, inputs, 'web');
    const runId = started.runId as string;
    await executor.advance(runId);
    await settle();
    return runId;
  }

  async function read(runId: string): Promise<StoredRun> {
    return (await base.runs.read(runId, null)) as StoredRun;
  }

  return {
    ...base,
    scheduler,
    events,
    sessions,
    trail,
    actions,
    registry,
    executor,
    remediations,
    recovery,
    run,
    read,
  };
}
