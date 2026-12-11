import type { Clock, IdGenerator } from '@domain/shared';
import {
  assertControllable,
  WorkflowRunNotFoundError,
  WorkflowRunStateConflictError,
} from '@domain/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import type { WorkflowTrail } from './ports/run-engine.port';
import type {
  RunRemediationRecord,
  RunTransition,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
import type { WorkflowRunExecutor } from './run-executor';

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

/** A run of the caller's, with the definition it runs. */
export interface LoadedRun {
  readonly run: StoredRun;
  readonly definition: WorkflowDefinition;
}

/** What writing a control needs: the engine, the ids, the clock and the trail. */
export interface ControlWriter {
  readonly executor: WorkflowRunExecutor;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly trail: WorkflowTrail | null;
}

/**
 * The caller's run and its definition — the controls of a run and of its batches (plan 32, B-29;
 * plan 34, B-17).
 *
 * @throws {WorkflowRunNotFoundError} none of the caller's
 * @throws {WorkflowRunImportedError} an imported run, which no control reaches (plan 33, D-23)
 */
export async function readControllable(
  runs: WorkflowRunRepository,
  executor: WorkflowRunExecutor,
  caller: ControlCaller,
): Promise<LoadedRun> {
  const run = await runs.read(caller.runId, caller.userId);
  if (run === null) {
    throw new WorkflowRunNotFoundError(caller.runId);
  }
  // An imported run is history: no control reaches it (plan 33, D-23) — asked before its
  // definition, which a loose version may not have.
  assertControllable(run);
  const definition = await executor.definitionOf(run);
  if (definition === null) {
    throw new WorkflowRunNotFoundError(caller.runId);
  }
  return { run, definition };
}

/**
 * [change] written as the control [name]: an entry of the run (who, from where, when) and a
 * `workflow.controlled` of the trail (S-99), with [details] besides the usual.
 *
 * @throws {WorkflowRunStateConflictError} another write got there first
 */
export async function writeControl(
  writer: ControlWriter,
  caller: ControlCaller,
  loaded: LoadedRun,
  name: string,
  change: RunTransition,
  details: Readonly<Record<string, unknown>> = {},
): Promise<StoredRun> {
  const { run, definition } = loaded;
  const now = writer.clock.now();
  const record: RunRemediationRecord = {
    id: writer.ids.next(),
    errorSeq: null,
    action: name,
    text: null,
    by: caller.userId,
    from: caller.from,
    at: now,
    outcome: 'applied',
  };
  const after = await writer.executor.write(run, definition, `control:${name}`, {
    ...change,
    remediation: record,
  });
  if (after === null) {
    throw new WorkflowRunStateConflictError(run.id, run.status, name);
  }
  await writer.trail?.record({
    userId: run.userId,
    kind: 'workflow.controlled',
    subjectId: run.id,
    subjectLabel: run.workflowName,
    details: { control: name, ...details, from: caller.from, status: after.status },
    at: now,
  });
  return after;
}

/** A run a control took up again goes on now. */
export function kickIfRunning(
  executor: WorkflowRunExecutor,
  outcome: ControlOutcome,
): ControlOutcome {
  if (outcome.applied && outcome.run.status === 'running') {
    executor.kick(outcome.run.id);
  }
  return outcome;
}
