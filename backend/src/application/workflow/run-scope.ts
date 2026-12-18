import type { WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { RunStepRecord, RunTransition, StoredRun } from './ports/workflow-run.repository';
import { handoffsOf, loopScope } from './run-items';

/** Where a run that has not finished is (the `position` of run@1), as the engine reads it. */
export interface RunPosition {
  readonly step: string;
  readonly seq: number;
  readonly attempt: number;
  /** The entry whose conversation a `resumeConversation` opens again (S-114). */
  readonly resumeFrom: number | null;
  /** What a person said the step it starts should know (plan 34, B-16, B-17): `remediation.guidance`. */
  readonly guidance: string | null;
  /**
   * The error a person chose to go past with `ignoreAndContinue` (plan 37, D-17): the step at this
   * position is `skipped` with it as its reason, and the run goes on by its `next`. `null` otherwise.
   */
  readonly ignored: string | null;
}

/** The position of [step] at entry [seq], as the run keeps it. */
export function positionOf(
  step: string,
  seq: number,
  attempt: number,
  since: Date,
  resumeFrom: number | null = null,
  item: number | null = null,
  guidance: string | null = null,
): Readonly<Record<string, unknown>> {
  return {
    step,
    seq,
    item,
    attempt,
    since: since.toISOString(),
    ...(resumeFrom === null ? {} : { resumeFrom }),
    ...(guidance === null ? {} : { guidance }),
  };
}

/**
 * The position of [entry]'s step tried once more, at the next entry — in its batch, inside a loop:
 * what a retry, a granted rule or an ignored delivery starts from.
 */
export function nextAttemptOf(
  run: Pick<StoredRun, 'steps'>,
  entry: Pick<RunStepRecord, 'step' | 'attempt' | 'item'>,
  now: Date,
): Readonly<Record<string, unknown>> {
  return positionOf(
    entry.step,
    nextSeq(run),
    entry.attempt + 1,
    now,
    null,
    entry.item?.index ?? null,
  );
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
    guidance: typeof raw['guidance'] === 'string' ? raw['guidance'] : null,
    ignored: typeof raw['ignored'] === 'string' ? raw['ignored'] : null,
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
 * more. Inside a loop, the visits are the batch's own (plan 34): each batch gets its `maxVisits`.
 */
export function visitOf(
  run: Pick<StoredRun, 'steps'>,
  step: string,
  attempt: number,
  item: { readonly loopSeq: number; readonly index: number } | null = null,
): number {
  const visits = run.steps
    .filter(
      (entry) =>
        entry.step === step &&
        (item === null || (entry.seq > item.loopSeq && entry.item?.index === item.index)),
    )
    .map((entry) => entry.visit);
  const last = Math.max(0, ...visits);
  return attempt > 1 && last > 0 ? last : last + 1;
}

/**
 * The limits of [run] with room for one more visit of [step] — in batch [item], inside a loop: a
 * person resuming a step by hand is not the loop going round again (plan 34, D-48).
 */
export function withVisit(
  run: Pick<StoredRun, 'steps' | 'limits'>,
  step: WorkflowStep,
  item: { readonly loopSeq: number; readonly index: number } | null,
): Readonly<Record<string, unknown>> {
  const next = visitOf(run, step.name, 1, item);
  if (next <= maxVisitsOf(run, step)) {
    return run.limits;
  }
  const visits = (run.limits['visits'] ?? {}) as Record<string, number>;
  return { ...run.limits, visits: { ...visits, [step.name]: next } };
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
 * entry — its state and its output —, the run — with the notes its batches left (`run.handoffs`,
 * plan 34) — and the workflow; and, for a step inside a loop ([at]), its batch (`item`, `iteration`,
 * the `as` of the loop).
 */
export function scopeOf(
  run: StoredRun,
  definition: WorkflowDefinition,
  now: Date,
  added: readonly RunStepRecord[] = [],
  at: string | null = null,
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
    run: { id: run.id, depth: run.depth, handoffs: handoffsOf(run) },
    // What a person said this step should know, once (plan 34, B-16): `default("")` when nothing.
    remediation: { guidance: guidanceAt(run) },
    workflow: { name: definition.name, version: run.version },
    now: now.toISOString(),
    ...(at === null ? {} : loopScope(run, definition, at)),
  };
}

/**
 * Where a run goes at the safe point between two steps (§11.2, S-146, S-147): on, or — when a control
 * waits for this point — paused there, keeping who paused it, or stopped there, to be continued from
 * the next step.
 */
export function heldAt(
  hold: RunHold | null,
  position: Readonly<Record<string, unknown>>,
  now: Date,
): RunTransition {
  if (hold?.kind === 'pause') {
    return { status: 'paused', position: withHold(position, hold) };
  }
  if (hold?.kind === 'stop') {
    return { status: 'stopped', position, finishedAt: now };
  }
  return { status: 'running', position };
}

/**
 * What the step in course was told: the guidance its entry carries — or, inside a batch, the latest
 * a person gave the batch, the guidance for the next batch included, which its first step took
 * (plan 34, D-49). The entries of a batch run follow one another; the walk stops where they end.
 */
function guidanceAt(run: StoredRun): string | null {
  const position = positionIn({ position: run.position ?? null });
  const entry = position === null ? null : entryAt(run, position.seq);
  if (entry === null || entry.guidance !== null) {
    return entry?.guidance ?? null;
  }
  return entry.item === null ? null : batchGuidance(run, entry.seq, entry.item.index);
}

/** The latest guidance of the entries of batch [index] right before [seq] — where they began. */
function batchGuidance(run: StoredRun, seq: number, index: number): string | null {
  const before = run.steps.filter((candidate) => candidate.seq < seq).reverse();
  for (const candidate of before) {
    if (candidate.item?.index !== index) {
      return null;
    }
    if (candidate.guidance !== null) {
      return candidate.guidance;
    }
  }
  return null;
}
