import type { ActionContext, StoredRun } from '@application/workflow';
import type { WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import { WORKFLOW_NOW, aRun } from '../builders/workflow.builder';

/** What the actions of a run are handed, built by hand: a run, a step, a context over both. */
export function run(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    ...aRun('wf-1', 'v-1', { id: 'run-1' }),
    origin: 'native',
    status: 'running',
    position: null,
    costAmount: '0',
    sessions: 0,
    summary: null,
    startedAt: WORKFLOW_NOW,
    finishedAt: null,
    rowVersion: 1,
    steps: [],
    items: [],
    remediations: [],
    decisions: [],
    wait: null,
    ...overrides,
  };
}

export function step(
  fields: Record<string, unknown>,
  name = 'work',
  action = 'session.start',
): WorkflowStep {
  return {
    name,
    action,
    fields,
    next: { kind: 'target', target: { kind: 'end' } },
    timeoutMs: null,
    maxVisits: 1,
    maxVisitsSaid: false,
    onError: 'fail',
    onExhausted: 'fail',
    notes: null,
    remediations: null,
    children: null,
    path: ['steps', name],
  };
}

export function context(
  fields: Record<string, unknown>,
  overrides: Partial<ActionContext> = {},
  steps: WorkflowStep[] = [],
): ActionContext {
  const own = step(fields);
  return {
    run: run(),
    definition: {
      engine: null,
      steps: new Map([own, ...steps].map((entry) => [entry.name, entry])),
      responders: { architect: null, reviewer: null },
    } as unknown as WorkflowDefinition,
    step: own,
    seq: 1,
    attempt: 1,
    visit: 1,
    item: null,
    scope: { run: { id: 'run-1' } },
    resume: null,
    claimSession: () => Promise.resolve(),
    ...overrides,
  };
}
