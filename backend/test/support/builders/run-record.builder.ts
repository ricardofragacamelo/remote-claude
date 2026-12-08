import type { WorkflowRun, WorkflowRunStep } from '@remote-claude/contracts';

/** One entry of a run's record, as `run@1` writes it. */
export function aRecordStep(
  seq: number,
  overrides: Partial<WorkflowRunStep> = {},
): WorkflowRunStep {
  return {
    seq,
    step: 'review',
    action: 'session.prompt',
    item: null,
    visit: 1,
    attempt: 1,
    status: 'succeeded',
    startedAt: '2026-12-07T10:00:00.000Z',
    finishedAt: '2026-12-07T10:01:00.000Z',
    durationMs: 60_000,
    cost: '0.10',
    session: null,
    prompt: null,
    output: null,
    error: null,
    guidance: null,
    waitingFor: null,
    ...overrides,
  };
}

/** The record of a run that ended well, as `GET /workflow-runs/:id` answers it (plan 33 tests). */
export function aRunRecord(overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return {
    format: 'remote-claude/run@1',
    id: '01JWRUN0000000000000000001',
    workflow: { id: 'wf1', name: 'Revisar', version: 2, hash: 'sha256:abc' },
    trigger: {
      on: 'manual',
      by: 'Ricardo',
      from: 'web',
      at: '2026-12-07T10:00:00.000Z',
      eventId: null,
      data: {},
    },
    inputs: {},
    status: 'succeeded',
    position: null,
    startedAt: '2026-12-07T10:00:00.000Z',
    finishedAt: '2026-12-07T10:05:00.000Z',
    durationMs: 300_000,
    cost: { amount: '0.42', unit: 'usd', budget: null },
    sessions: 2,
    depth: 0,
    parentRunId: null,
    limits: {
      maxDepth: 3,
      maxRunsPerHour: 10,
      timeoutMs: 3_600_000,
      maxCostUsd: null,
      maxSessions: 5,
      concurrency: 'skip',
      maxParallel: 1,
      maxVisits: 3,
    },
    summary: 'All done.',
    counts: { steps: 1, decisions: 0, remediations: 0, errors: 0 },
    steps: [aRecordStep(1)],
    decisions: [],
    remediations: [],
    origin: 'native',
    ...overrides,
  };
}
