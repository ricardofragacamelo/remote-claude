import type { Clock, IdGenerator } from '@domain/shared';
import {
  WorkflowAlreadyRunningError,
  WorkflowWorkspaceBusyError,
  WorkflowHeldQueueFullError,
  WorkflowInputsInvalidError,
  WorkflowNotActiveError,
  WorkflowNotFoundError,
  WorkflowRunRateLimitedError,
  scalarHolds,
  WORKFLOW_MAX_ITEMS,
} from '@domain/workflow';
import type { WorkflowInput, WorkflowInputProblem } from '@domain/workflow';
import { RATE_RETRY_SECONDS } from './admission';
import type { AdmissionOutcome, ManualRun, WorkflowAdmission } from './admission';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { WorkflowTrail } from './ports/run-engine.port';
import type { TriggerIndex } from './trigger-index';

/** What a manual run answers (`202`): the run, or the trigger held by the global switch (D-18). */
export interface ManualRunStarted {
  readonly runId: string | null;
  readonly held: boolean;
}

/** Whether [value] is what an input of [type] takes. */
function fits(type: string, value: unknown, options: readonly string[]): boolean {
  switch (type) {
    case 'list':
      return Array.isArray(value) && value.every((item) => typeof item === 'string');
    case 'enum':
      return typeof value === 'string' && options.includes(value);
    default:
      return scalarHolds(type, value);
  }
}

/**
 * The rule [value] breaks as [input] — its type, or, for a list, more batches than a loop runs
 * (plan 34, S-23), refused here rather than at the loop — or `null`.
 */
function ruleBroken(input: WorkflowInput, value: unknown): string | null {
  if (input.type === 'list' && Array.isArray(value) && value.length > WORKFLOW_MAX_ITEMS) {
    return 'maxItems';
  }
  return fits(input.type, value, input.options) ? null : input.type;
}

/**
 * The inputs of a manual run against what the workflow declares (S-78): each declared one present
 * when required and of its type, nothing undeclared; the defaults fill what is absent.
 *
 * @throws {WorkflowInputsInvalidError} with each field in `details[]`
 */
export function checkedInputs(
  declared: readonly WorkflowInput[],
  given: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const details: WorkflowInputProblem[] = [];
  const inputs: Record<string, unknown> = {};
  for (const input of declared) {
    const value = given[input.name] ?? input.defaultValue;
    if (value === null || value === undefined) {
      if (input.required) {
        details.push({ field: input.name, rule: 'required' });
      }
    } else {
      const rule = ruleBroken(input, value);
      if (rule === null) {
        inputs[input.name] = value;
      } else {
        details.push({ field: input.name, rule });
      }
    }
  }
  for (const name of Object.keys(given)) {
    if (!declared.some((input) => input.name === name)) {
      details.push({ field: name, rule: 'unknown' });
    }
  }
  if (details.length > 0) {
    throw new WorkflowInputsInvalidError(details);
  }
  return inputs;
}

/**
 * Running a workflow by hand (plan 32, B-17): the inputs checked, the workflow on, and the same
 * admission as any other trigger — refused out loud where an event would be dropped in silence.
 */
export class WorkflowManualRuns {
  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly index: TriggerIndex,
    private readonly admission: WorkflowAdmission,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    // The account trail: who ran it by hand, from where (B-24, S-118).
    private readonly trail: WorkflowTrail | null = null,
  ) {}

  /**
   * @throws {WorkflowNotFoundError} none of the user's
   * @throws {WorkflowNotActiveError} no active version (S-79)
   * @throws {WorkflowInputsInvalidError} the inputs do not fit (S-78)
   * @throws {WorkflowAlreadyRunningError} its concurrency refuses (S-81, S-252)
   * @throws {WorkflowRunRateLimitedError} past `maxRunsPerHour` (S-83)
   * @throws {WorkflowHeldQueueFullError} paused, with its queue full (S-255)
   */
  async start(
    workflowId: string,
    userId: string,
    inputs: Readonly<Record<string, unknown>>,
    from: ManualRun['from'],
    locale: string | null = null,
  ): Promise<ManualRunStarted> {
    if ((await this.workflows.find(workflowId, userId)) === null) {
      throw new WorkflowNotFoundError(workflowId);
    }
    const entry = this.index.entry(workflowId);
    if (entry === null) {
      throw new WorkflowNotActiveError(workflowId);
    }
    const checked = checkedInputs(entry.definition.inputs, inputs);
    const outcome = await this.admission.admit(
      entry,
      {
        on: 'manual',
        eventId: this.ids.next(),
        userId,
        depth: 0,
        data: { inputs: checked, startedBy: userId, from, at: this.clock.now().toISOString() },
      },
      { by: userId, from, inputs: checked, locale },
    );
    const started = answer(workflowId, outcome);
    await this.trail?.record({
      userId,
      kind: 'workflow.triggered',
      subjectId: workflowId,
      subjectLabel: entry.name,
      details: {
        from,
        runId: started.runId,
        held: started.held,
        inputs: Object.keys(checked).length,
      },
      at: this.clock.now(),
    });
    return started;
  }
}

/** What a request to run answers: the run, the trigger held in the pause, or the refusal (S-79…S-83). */
export function answer(workflowId: string, outcome: AdmissionOutcome): ManualRunStarted {
  switch (outcome.kind) {
    case 'created':
      return { runId: outcome.runId, held: false };
    case 'held':
      return { runId: null, held: true };
    default:
      throw refusalOf(workflowId, outcome);
  }
}

function refusalOf(
  workflowId: string,
  outcome: Extract<AdmissionOutcome, { kind: 'discarded' }>,
): Error {
  if (outcome.reason === 'heldFull') {
    return new WorkflowHeldQueueFullError(workflowId, outcome.limit);
  }
  if (outcome.reason === 'rate') {
    return new WorkflowRunRateLimitedError(outcome.limit, RATE_RETRY_SECONDS);
  }
  if (outcome.reason === 'workspaceBusy') {
    return new WorkflowWorkspaceBusyError(outcome.folder ?? '', outcome.holder ?? null);
  }
  // `concurrency` — a manual run is depth 0 and has a key of its own, so nothing else refuses it.
  return new WorkflowAlreadyRunningError(workflowId, outcome.limit);
}
