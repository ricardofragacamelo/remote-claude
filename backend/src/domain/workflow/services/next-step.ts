import type {
  FallbackRule,
  StepTarget,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';
import { evaluateCondition } from './condition';
import type { ConditionNote, PatternMatcher } from './condition';

/** Where the run goes after a step, and what the conditions it read had to say for the log. */
export interface NextResolution {
  readonly target: StepTarget;
  readonly notes: readonly ConditionNote[];
}

/**
 * Where the run goes after [step] (proposal §6.2; plan 32, B-08, B-19): its one target, or the first
 * branch whose `when` holds over [scope] — the one without `when` is the otherwise. No branch that
 * holds and no otherwise is the end, as a list that ran out.
 */
export function nextOf(
  step: WorkflowStep,
  scope: Readonly<Record<string, unknown>>,
  matcher: PatternMatcher,
): NextResolution {
  if (step.next.kind === 'target') {
    return { target: step.next.target, notes: [] };
  }

  const notes: ConditionNote[] = [];
  for (const branch of step.next.branches) {
    if (branch.when === null) {
      return { target: branch.target, notes };
    }
    const outcome = evaluateCondition(branch.when, scope, matcher);
    notes.push(...outcome.notes);
    if (outcome.value) {
      return { target: branch.target, notes };
    }
  }
  return { target: { kind: 'end' }, notes };
}

/**
 * What a fallback (`onError`, `onExhausted`) decides: fail the run, or go on — to [continueTo], the
 * target the step's own `next` names, or to a step of its own.
 */
export type FallbackDecision =
  { readonly kind: 'fail' } | { readonly kind: 'go'; readonly target: StepTarget };

export function fallbackOf(rule: FallbackRule, continueTo: () => StepTarget): FallbackDecision {
  if (rule === 'fail') {
    return { kind: 'fail' };
  }
  return { kind: 'go', target: rule === 'continue' ? continueTo() : rule };
}
