import type { WorkflowAvailability } from '@domain/workflow';

/**
 * What plan 32 runs (D-07): the actions and triggers it brings, and its own fields. Plans 34, 35 and
 * 37 add theirs when they register their executors.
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
