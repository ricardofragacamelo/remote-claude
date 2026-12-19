import type { WorkflowAvailability } from '@domain/workflow';

/**
 * What plan 32 runs (D-07): the actions and triggers it brings, and its own fields. Plans 34, 35 and
 * 37 add theirs when they register their executors ({@link WORKFLOW_AVAILABILITY}).
 */
export const PLAN_32_AVAILABILITY: WorkflowAvailability = {
  actions: new Set([
    'session.start',
    'session.prompt',
    'session.interrupt',
    'session.close',
    'notify',
    'decision.request',
    'wait',
    'workflow.run',
  ]),
  triggers: new Set([
    'manual',
    'session.started',
    'session.turnCompleted',
    'session.closed',
    'session.questionAsked',
    'session.planProposed',
    'permission.requested',
    'tool.completed',
    'files.changed',
    'workflow.runFinished',
  ]),
  plans: new Set([32]),
};

/**
 * What runs once plan 34 brings its loops (F1): the batches of a `foreach` or a `repeat`, the handoff
 * note and the iterations of a `repeat`. Its other fields — `verify`, `git`, `autonomy` — turn on with
 * the phases that bring them; F2 brings `verify`.
 */
export const WORKFLOW_AVAILABILITY: WorkflowAvailability = {
  actions: new Set([
    ...PLAN_32_AVAILABILITY.actions,
    'foreach',
    'repeat',
    'verify',
    'diagnose',
    'preflight',
    // Plan 35: a workflow answers a question or a plan of a session.
    'question.answer',
    'plan.decide',
    // Plan 37, F1: the owner's own mail.
    'email.send',
    // Plan 37, F2: an address of the allowlist.
    'webhook.call',
  ]),
  // Plan 37, F3: the time of a `schedule`, fired by its job.
  triggers: new Set([...PLAN_32_AVAILABILITY.triggers, 'schedule']),
  plans: PLAN_32_AVAILABILITY.plans,
  fields: new Set([
    'output:handoff',
    'limits.maxIterations',
    'verify',
    'autonomy',
    'git',
    // Plan 35, B-20: the architect and the reviewer a workflow writes over.
    'responders',
  ]),
};
