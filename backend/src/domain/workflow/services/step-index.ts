import type {
  WorkflowDefinition,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';

/**
 * Every step of a workflow, sub-flows included, by name (plan 34, B-06): a name is one in the whole
 * workflow (S-234), so the engine finds the step of an entry wherever it is, and the loop it runs in.
 */

/** The actions that run a sub-flow, once per batch. */
export const LOOP_ACTIONS: readonly string[] = ['foreach', 'repeat'];

/** A step, and the `foreach` or `repeat` whose sub-flow it is in — `null` at the top. */
export interface StepPlace {
  readonly step: WorkflowStep;
  readonly loop: WorkflowStep | null;
}

const INDEXES = new WeakMap<WorkflowDefinition, ReadonlyMap<string, StepPlace>>();

function collect(
  steps: ReadonlyMap<string, WorkflowStep>,
  loop: WorkflowStep | null,
  into: Map<string, StepPlace>,
): void {
  for (const step of steps.values()) {
    into.set(step.name, { step, loop });
    if (step.children !== null) {
      collect(step.children, step, into);
    }
  }
}

/** The places of every step of [definition] — built once per definition. */
export function stepPlaces(definition: WorkflowDefinition): ReadonlyMap<string, StepPlace> {
  const known = INDEXES.get(definition);
  if (known !== undefined) {
    return known;
  }
  const index = new Map<string, StepPlace>();
  collect(definition.steps, null, index);
  INDEXES.set(definition, index);
  return index;
}

/** The step called [name], at any depth. */
export function stepOf(definition: WorkflowDefinition, name: string): WorkflowStep | undefined {
  return stepPlaces(definition).get(name)?.step;
}

/** The loop whose sub-flow [name] is in, or `null` for a step at the top. */
export function loopOf(definition: WorkflowDefinition, name: string): WorkflowStep | null {
  return stepPlaces(definition).get(name)?.loop ?? null;
}

/** The loops [name] runs in, the innermost first. */
export function loopsAround(definition: WorkflowDefinition, name: string): readonly WorkflowStep[] {
  const loops: WorkflowStep[] = [];
  for (let loop = loopOf(definition, name); loop !== null; loop = loopOf(definition, loop.name)) {
    loops.push(loop);
  }
  return loops;
}

/** The first step of a loop's sub-flow — where every batch starts. */
export function firstChildOf(loop: WorkflowStep): WorkflowStep {
  const first = loop.children?.values().next().value;
  if (first === undefined) {
    throw new Error(`the loop ${loop.name} has no steps`);
  }
  return first;
}

/**
 * The diagnosis a failure of [name] that escalates goes through first (plan 34, S-79): the `diagnose`
 * step of the loop it runs in — a model of the product has one in every batch — so the person is
 * asked with a diagnosis, never without one when the batch could have had it. `null` at the top, in
 * a loop with none, and for the diagnosis itself.
 */
export function diagnosisBefore(definition: WorkflowDefinition, name: string): string | null {
  const loop = loopOf(definition, name);
  const own = stepOf(definition, name);
  if (loop === null || own === undefined || own.action === 'diagnose') {
    return null;
  }
  const found = [...(loop.children?.values() ?? [])].find((step) => step.action === 'diagnose');
  return found?.name ?? null;
}
