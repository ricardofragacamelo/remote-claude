import {
  DecisionRequestAction,
  DiagnoseAction,
  ForeachAction,
  RepeatAction,
  PreflightAction,
  RunAutonomy,
  RunGit,
  RunParking,
  RunCommands,
  RunEscalations,
  SessionStartAction,
  VerifyAction,
  WorkflowActionRegistry,
  WorkflowItemControls,
  WorkflowRunControls,
  WorkflowRunExecutor,
  WorkflowRunRemediations,
  WorkRemediations,
  WORKFLOW_REMEDIATIONS,
} from '@application/workflow';
import type { StoredRun, WorkflowTrailEntry } from '@application/workflow';
import { WORKFLOW_OWNER } from '../builders/workflow.builder';
import {
  ClockScheduler,
  FakeRunSessions,
  RecordedRunEvents,
  ScriptedAction,
  settle,
} from './engine-harness';
import { FakeDesk, FakeNotifier, FakeWorkflowSessions } from './actions-harness';
import { FakeCommands, FakeRules } from './fake-verification';
import { FakeGit } from './fake-git';
import { triggerHarness } from './trigger-harness';
import { CEILINGS } from './workflows';

/**
 * The engine of the chained work (plan 34, F3): the real actions — sessions, decisions, loops,
 * verification, diagnosis — over fakes of the sessions, the box, the commands and the rules; the
 * remediations of the batches, the decisions of escalations and the controls of the batches.
 */
export function chainedHarness() {
  const base = triggerHarness();
  const scheduler = new ClockScheduler(base.clock);
  const events = new RecordedRunEvents();
  const runSessions = new FakeRunSessions();
  const sessions = new FakeWorkflowSessions();
  const desk = new FakeDesk();
  const notifier = new FakeNotifier();
  const fake = new FakeCommands();
  const rules = new FakeRules();
  const trail: WorkflowTrailEntry[] = [];
  const record = { record: (entry: WorkflowTrailEntry) => Promise.resolve(void trail.push(entry)) };
  const commands = new RunCommands(fake);
  const git = new FakeGit();
  const notify = new ScriptedAction('notify');
  const registry = new WorkflowActionRegistry([
    notify,
    new SessionStartAction(sessions, desk),
    new DecisionRequestAction(desk, base.clock),
    new ForeachAction(50),
    new RepeatAction(),
    new VerifyAction(commands, rules, desk, record, base.clock, {
      logMaxBytes: 4_096,
      defaultTimeoutMs: 60_000,
    }),
    new DiagnoseAction(sessions),
    new PreflightAction(rules, git, base.runs, sessions, desk),
  ]);
  const executor = new WorkflowRunExecutor(
    base.runs,
    base.workflows,
    registry,
    base.installation,
    runSessions,
    events,
    base.clock,
    scheduler,
    WORKFLOW_REMEDIATIONS,
  );
  commands.attach(
    (runId, fact) => executor.wake(runId, fact),
    (_runId, error) => events.crashed('commands', error),
  );
  const escalations = new RunEscalations(desk);
  executor.attachEscalations(escalations);
  const remediations = new WorkflowRunRemediations(
    base.runs,
    executor,
    base.ids,
    base.clock,
    CEILINGS,
    record,
    new WorkRemediations({
      workflows: base.workflows,
      rules,
      ceilings: CEILINGS,
      home: '/home/user',
    }),
    escalations,
  );
  executor.attachProfile(new RunAutonomy(remediations));
  const runGit = new RunGit(git, record, base.clock);
  executor.attachGit(runGit);
  const parking = new RunParking(executor, scheduler);
  const controls = new WorkflowRunControls(
    base.runs,
    executor,
    sessions,
    base.ids,
    base.clock,
    CEILINGS,
    record,
  );
  const items = new WorkflowItemControls(
    base.runs,
    executor,
    remediations,
    base.ids,
    base.clock,
    record,
    runGit,
  );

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

  /** The turn [sessionId] of [runId] waited for ended — completed, with [data] over it. */
  async function turn(runId: string, sessionId: string, data: Record<string, unknown> = {}) {
    await executor.wake(runId, {
      kind: 'turn',
      reference: sessionId,
      data: {
        outcome: 'completed',
        structured: null,
        outputInvalid: false,
        lastMessage: 'ok',
        costUsd: null,
        ...data,
      },
    });
    await settle();
  }

  return {
    ...base,
    scheduler,
    events,
    sessions,
    desk,
    notifier,
    fake,
    rules,
    git,
    runGit,
    parking,
    trail,
    commands,
    notify,
    registry,
    executor,
    escalations,
    remediations,
    controls,
    items,
    run,
    read,
    turn,
  };
}
