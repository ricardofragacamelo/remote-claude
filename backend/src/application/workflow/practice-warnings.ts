import { FlowGraph, maxFiresPerHour, parseSchedule } from '@domain/workflow';
import type {
  IssuePath,
  StepTarget,
  WorkflowDefinition,
  WorkflowIssue,
  WorkflowStep,
} from '@domain/workflow';
import type { IssueFix } from './workflow-sketch';

/** A warning of good practice, with the correction when it is certain (plan 42, D-05). */
export interface PracticeIssue extends WorkflowIssue {
  readonly fix?: IssueFix;
}

/** The actions whose failure a step should say what to do with: a session, a check (D-05). */
const FALLIBLE: ReadonlySet<string> = new Set([
  'session.start',
  'session.prompt',
  'preflight',
  'verify',
  'diagnose',
]);

/** The actions that deliver outside (plan 37): a failure is a `deliveryFailed` (D-17). */
const DELIVERIES: ReadonlySet<string> = new Set(['email.send', 'webhook.call']);

/** The remediations that answer a failed delivery. */
const DELIVERY_REMEDIATIONS = ['retry', 'ignoreAndContinue'];

/** More times an hour than this is more than once every 5 minutes (D-17). */
const FREQUENT_PER_HOUR = 12;

/** What the correction of a loop with no ceiling writes (D-05). */
const LOOP_CEILING = '10';

function dotted(path: IssuePath): string {
  return path.map(String).join('.');
}

function isEnd(target: StepTarget | 'fail' | 'continue'): boolean {
  return typeof target === 'object' && target.kind === 'end';
}

/** Whether a walk from [step] can leave its list for the end. */
function ends(step: WorkflowStep): boolean {
  const next =
    step.next.kind === 'target'
      ? [step.next.target]
      : step.next.branches.map((branch) => branch.target);
  return next.some(isEnd) || isEnd(step.onError) || isEnd(step.onExhausted);
}

/** Whether [step] closes the session [start] opened. */
function closes(step: WorkflowStep, start: string): boolean {
  const named = step.fields['session'];
  return (
    step.action === 'session.close' &&
    typeof named === 'string' &&
    (named.trim() === start || named.includes(`steps.${start}.`))
  );
}

/** The steps of [steps] a walk from [start] reaches without going through a step that closes it. */
function openWays(steps: ReadonlyMap<string, WorkflowStep>, start: string): WorkflowStep[] {
  const open = new Map([...steps].filter(([, step]) => !closes(step, start)));
  const graph = new FlowGraph(open);
  return [...open.values()].filter(
    (step) => step.name === start || graph.before(step.name).has(start),
  );
}

/** A name no step of [steps] has, from [base]. */
function freeStep(steps: ReadonlyMap<string, WorkflowStep>, base: string): string {
  for (let number = 1; ; number += 1) {
    const name = number === 1 ? base : `${base}_${String(number)}`;
    if (!steps.has(name)) {
      return name;
    }
  }
}

/**
 * A session opened to stay open (`closeAfter: false`) that some way reaches the end of its list
 * without a `session.close` of it (D-05). With no close of it at all, the correction appends one at
 * the end of the list — the way that falls off the list goes through it.
 */
function sessionsLeftOpen(steps: ReadonlyMap<string, WorkflowStep>): PracticeIssue[] {
  const found: PracticeIssue[] = [];
  for (const step of steps.values()) {
    if (step.action !== 'session.start' || step.fields['closeAfter'] !== false) {
      continue;
    }
    if (!openWays(steps, step.name).some(ends)) {
      continue;
    }
    const closed = [...steps.values()].some((each) => closes(each, step.name));
    const name = freeStep(steps, `close_${step.name}`);
    found.push({
      path: step.path,
      messageKey: 'workflow.warning.sessionNeverClosed',
      params: { step: step.name },
      ...(closed
        ? {}
        : {
            fix: {
              kind: 'insertStep',
              path: dotted(step.path.slice(0, -1)),
              field: name,
              value: `action: session.close\nsession: "{{ steps.${step.name}.output.sessionId }}"\n`,
            },
          }),
    });
  }
  return found;
}

/** One rule of a step on its own: whether it speaks, and the correction when it is certain. */
interface StepRule {
  readonly messageKey: string;
  readonly applies: (step: WorkflowStep) => boolean;
  readonly fix?: (step: WorkflowStep) => IssueFix;
}

/** Whether a failure of [step] fails the run, with nothing written to say otherwise. */
function failsTheRun(step: WorkflowStep): boolean {
  return step.onError === 'fail';
}

const STEP_RULES: readonly StepRule[] = [
  {
    messageKey: 'workflow.warning.failureUnhandled',
    applies: (step) => FALLIBLE.has(step.action) && failsTheRun(step) && step.remediations === null,
  },
  {
    messageKey: 'workflow.warning.deliveryUnhandled',
    applies: (step) =>
      DELIVERIES.has(step.action) &&
      failsTheRun(step) &&
      !(step.remediations ?? []).some((each) => DELIVERY_REMEDIATIONS.includes(each)),
  },
  {
    messageKey: 'workflow.warning.contentLeaving',
    applies: (step) => step.action === 'webhook.call' && step.fields['includeContent'] === true,
  },
  {
    messageKey: 'workflow.warning.loopUnbounded',
    applies: (step) => step.action === 'repeat' && step.fields['maxIterations'] === undefined,
    fix: (step) => ({
      kind: 'addField',
      path: dotted(step.path),
      field: 'maxIterations',
      value: LOOP_CEILING,
    }),
  },
];

/** The warnings of one step on its own. */
function stepWarnings(step: WorkflowStep): PracticeIssue[] {
  return STEP_RULES.filter((rule) => rule.applies(step)).map((rule) => ({
    path: step.path,
    messageKey: rule.messageKey,
    params: { step: step.name },
    ...(rule.fix === undefined ? {} : { fix: rule.fix(step) }),
  }));
}

/** Every list of steps of [steps], its sub-flows included. */
function listsOf(
  steps: ReadonlyMap<string, WorkflowStep>,
): readonly ReadonlyMap<string, WorkflowStep>[] {
  return [
    steps,
    ...[...steps.values()].flatMap((step) =>
      step.children === null ? [] : listsOf(step.children),
    ),
  ];
}

/** A `schedule` that fires too often, and a scheduled session with no ceiling (D-17). */
function scheduleWarnings(definition: WorkflowDefinition): PracticeIssue[] {
  if (definition.trigger.on !== 'schedule') {
    return [];
  }
  const found: PracticeIssue[] = [];
  const reading = parseSchedule(
    definition.trigger.fields['cron'],
    definition.trigger.fields['timezone'],
    'UTC',
  );
  const perHour = reading.kind === 'invalid' ? 0 : maxFiresPerHour(reading.schedule.cron);
  if (perHour > FREQUENT_PER_HOUR) {
    found.push({
      path: ['trigger', 'cron'],
      messageKey: 'workflow.warning.scheduleFrequent',
      params: { perHour },
    });
  }
  const bounded = ['maxCostUsd', 'timeout'].some((limit) => definition.limitsGiven.includes(limit));
  const session = listsOf(definition.steps)
    .flatMap((list) => [...list.values()])
    .find((step) => step.action === 'session.start');
  if (!bounded && session !== undefined) {
    found.push({
      path: session.path,
      messageKey: 'workflow.warning.scheduledSessionUnbounded',
      params: { step: session.name },
    });
  }
  return found;
}

/**
 * The warnings of good practice of [definition] (plan 42, B-06, D-05, D-17): a session left open, a
 * failure nobody handles, a loop with no ceiling, a delivery whose failure nobody handles, content
 * that leaves, a schedule too frequent and a scheduled session with no ceiling. Warnings only: they
 * never change `valid` nor keep a version from activating (S-44).
 */
export function practiceWarnings(definition: WorkflowDefinition): readonly PracticeIssue[] {
  const lists = listsOf(definition.steps);
  return [
    ...lists.flatMap(sessionsLeftOpen),
    ...lists.flatMap((list) => [...list.values()].flatMap(stepWarnings)),
    ...scheduleWarnings(definition),
  ];
}

/** The correction of an issue that carries one — a warning of good practice — or `null`. */
export function practiceFixOf(issue: WorkflowIssue): IssueFix | null {
  return (issue as PracticeIssue).fix ?? null;
}

/**
 * The correction of a step nobody reaches (D-20): remove it — a person confirms. The validation
 * already says it as an error (`workflow.error.unreachable`); this is the fix it gains.
 */
export function unreachableFixOf(issue: WorkflowIssue): IssueFix | null {
  const step = issue.params['step'];
  if (issue.messageKey !== 'workflow.error.unreachable' || typeof step !== 'string') {
    return null;
  }
  return { kind: 'removeStep', path: dotted(issue.path.slice(0, -1)), field: step, value: null };
}
