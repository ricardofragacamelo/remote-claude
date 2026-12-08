import type { WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { RunStepRecord, StoredRun } from './ports/workflow-run.repository';

/** Where a run that has not finished is (the `position` of run@1), as the engine reads it. */
export interface RunPosition {
  readonly step: string;
  readonly seq: number;
  readonly attempt: number;
  /** The entry whose conversation a `resumeConversation` opens again (S-114). */
  readonly resumeFrom: number | null;
}

/** The position of [step] at entry [seq], as the run keeps it. */
export function positionOf(
  step: string,
  seq: number,
  attempt: number,
  since: Date,
  resumeFrom: number | null = null,
): Readonly<Record<string, unknown>> {
  return {
    step,
    seq,
    item: null,
    attempt,
    since: since.toISOString(),
    ...(resumeFrom === null ? {} : { resumeFrom }),
  };
}

/**
 * A control waiting for the safe point (§11.2): a pause or a stop asked while a step is in course —
 * and, once paused, who paused it (the global switch resumes only what it paused). `by` is a person
 * or the switch.
 */
export interface RunHold {
  readonly kind: 'pause' | 'stop';
  readonly by: 'person' | 'switch';
}

/** The control [run] holds, or `null`. */
export function holdOf(run: Pick<StoredRun, 'position'>): RunHold | null {
  const hold = run.position?.['hold'];
  if (typeof hold !== 'object' || hold === null) {
    return null;
  }
  const raw = hold as Readonly<Record<string, unknown>>;
  return (raw['kind'] === 'pause' || raw['kind'] === 'stop') &&
    (raw['by'] === 'person' || raw['by'] === 'switch')
    ? { kind: raw['kind'], by: raw['by'] }
    : null;
}

/** [position] with [hold] — or without one, for `null`. */
export function withHold(
  position: Readonly<Record<string, unknown>> | null,
  hold: RunHold | null,
): Readonly<Record<string, unknown>> | null {
  if (position === null) {
    return null;
  }
  const rest = Object.fromEntries(Object.entries(position).filter(([key]) => key !== 'hold'));
  return hold === null ? rest : { ...rest, hold: { ...hold } };
}

/** The position [run] keeps — `null` when it has none, or one the engine did not write. */
export function positionIn(run: Pick<StoredRun, 'position'>): RunPosition | null {
  const raw = run.position;
  if (raw === null || typeof raw['step'] !== 'string' || typeof raw['seq'] !== 'number') {
    return null;
  }
  return {
    step: raw['step'],
    seq: raw['seq'],
    attempt: typeof raw['attempt'] === 'number' ? raw['attempt'] : 1,
    resumeFrom: typeof raw['resumeFrom'] === 'number' ? raw['resumeFrom'] : null,
  };
}

/** The entry after every one of [run]'s and of [added]. */
export function nextSeq(
  run: Pick<StoredRun, 'steps'>,
  added: readonly RunStepRecord[] = [],
): number {
  return (
    Math.max(0, ...run.steps.map((entry) => entry.seq), ...added.map((entry) => entry.seq)) + 1
  );
}

/** The entry of the timeline at [seq], when there is one. */
export function entryAt(run: Pick<StoredRun, 'steps'>, seq: number): RunStepRecord | null {
  return run.steps.find((entry) => entry.seq === seq) ?? null;
}

/**
 * Which visit of [step] an entry is (§6.5): a retry is the same visit again; anything else is one
 * more.
 */
export function visitOf(run: Pick<StoredRun, 'steps'>, step: string, attempt: number): number {
  const visits = run.steps.filter((entry) => entry.step === step).map((entry) => entry.visit);
  const last = Math.max(0, ...visits);
  return attempt > 1 && last > 0 ? last : last + 1;
}

/** The visits [step] may have in [run] — its `maxVisits`, or what a remediation raised it to (S-113). */
export function maxVisitsOf(run: Pick<StoredRun, 'limits'>, step: WorkflowStep): number {
  const raised = run.limits['visits'];
  const value =
    typeof raised === 'object' && raised !== null
      ? (raised as Record<string, unknown>)[step.name]
      : undefined;
  return typeof value === 'number' ? value : step.maxVisits;
}

/**
 * A step's output as templates and conditions read it: the fields of its structured output under
 * their own names too — `steps.review.output.verdict`, as the format writes it (proposal §6.1) —,
 * beside what the step gives back itself (`text`, `structured`, `costUsd`…). A field of the schema
 * named like one of those is the schema's.
 */
function readableOutput(
  output: Readonly<Record<string, unknown>> | null,
): Readonly<Record<string, unknown>> {
  const structured = output?.['structured'];
  return typeof structured === 'object' && structured !== null && !Array.isArray(structured)
    ? { ...output, ...(structured as Readonly<Record<string, unknown>>) }
    : (output ?? {});
}

/**
 * What templates and conditions read in a run (§9): the inputs, the trigger, each step's latest
 * entry — its state and its output —, the run and the workflow.
 */
export function scopeOf(
  run: StoredRun,
  definition: WorkflowDefinition,
  now: Date,
  added: readonly RunStepRecord[] = [],
): Readonly<Record<string, unknown>> {
  const steps: Record<string, unknown> = {};
  for (const entry of [...run.steps, ...added]) {
    steps[entry.step] = { status: entry.status, output: readableOutput(entry.output) };
  }
  const data = run.trigger['data'];
  return {
    inputs: run.inputs,
    trigger: { ...(typeof data === 'object' && data !== null ? data : {}), on: run.trigger['on'] },
    steps,
    run: { id: run.id, depth: run.depth },
    workflow: { name: definition.name, version: run.version },
    now: now.toISOString(),
  };
}
