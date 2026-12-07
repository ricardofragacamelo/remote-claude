import { vi } from 'vitest';
import { createElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type {
  WorkflowRun,
  WorkflowRunPagePayload,
  WorkflowRunRemediation,
  WorkflowRunStep,
  WorkflowRunSummary,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';

/**
 * The runs of a workflow, as the contract carries them, for the unit specs of the workflow feature —
 * one place, so the watch, the cache and the hooks agree on what a valid run looks like.
 */

const AT = '2026-12-01T10:00:00.000Z';

/** A run as a list and the watch describe it. */
export function aRunSummary(
  id: string,
  overrides: Partial<WorkflowRunSummary> = {},
): WorkflowRunSummary {
  return {
    id,
    workflowId: 'wf-1',
    workflowName: 'Review',
    version: 1,
    status: 'running',
    trigger: 'manual',
    startedAt: AT,
    finishedAt: null,
    cost: { amount: '0.10', unit: 'usd', budget: null },
    position: null,
    origin: 'native',
    sessions: 1,
    durationMs: 1_000,
    ...overrides,
  };
}

/** One execution of a step, in the timeline of a run. */
export function aStep(seq: number, overrides: Partial<WorkflowRunStep> = {}): WorkflowRunStep {
  return {
    seq,
    step: `step-${String(seq)}`,
    action: 'session.start',
    item: null,
    visit: 1,
    attempt: 1,
    status: 'running',
    startedAt: AT,
    finishedAt: null,
    durationMs: null,
    cost: null,
    session: null,
    prompt: null,
    output: null,
    error: null,
    guidance: null,
    waitingFor: null,
    ...overrides,
  };
}

/** A remediation or a control applied to a run. */
export function aRemediation(
  overrides: Partial<WorkflowRunRemediation> = {},
): WorkflowRunRemediation {
  return {
    at: AT,
    errorSeq: null,
    action: 'pause',
    text: null,
    by: 'user-1',
    from: 'mobile',
    outcome: 'applied',
    ...overrides,
  };
}

/** A run, whole, as `GET /workflow-runs/:id` answers it. */
export function aRun(id: string, overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return {
    format: 'remote-claude/run@1',
    id,
    workflow: { id: 'wf-1', name: 'Review', version: 1, hash: 'sha256:abc' },
    trigger: { on: 'manual', by: 'user-1', from: 'web', at: AT, eventId: null, data: {} },
    inputs: {},
    status: 'running',
    position: null,
    startedAt: AT,
    finishedAt: null,
    durationMs: 1_000,
    cost: { amount: '0.10', unit: 'usd', budget: null },
    sessions: 1,
    depth: 0,
    parentRunId: null,
    limits: {
      maxDepth: 3,
      maxRunsPerHour: 10,
      timeoutMs: 60_000,
      maxCostUsd: null,
      maxSessions: 5,
      concurrency: 'queue',
      maxParallel: 1,
      maxVisits: 3,
    },
    summary: null,
    counts: { steps: 0, decisions: 0, remediations: 0, errors: 0 },
    steps: [],
    decisions: [],
    remediations: [],
    origin: 'native',
    ...overrides,
  };
}

/** A page of runs, as `GET /workflow-runs` answers it. */
export function aRunPage(...items: WorkflowRunSummary[]): WorkflowRunPagePayload {
  return { items, nextCursor: null };
}

/**
 * A query cache of its own, and the wrapper that hands it to a hook — the spec reads the cache the
 * hook wrote, and nothing is retried, so a refusal is seen at once.
 */
export function aQueryClient(): {
  client: QueryClient;
  wrapper: (props: { readonly children: ReactNode }) => ReactElement;
} {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    client,
    wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
  };
}

/**
 * `GET /workflow-runs…` answered with [page], and `GET /workflow-runs/:id` with [runOf] of the id —
 * the spy, so a spec counts what was read again.
 */
export function serveRunReads(page: WorkflowRunPagePayload, runOf: (id: string) => WorkflowRun) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    const list = path === '/workflow-runs' || path.startsWith('/workflow-runs?');
    const id = decodeURIComponent(path.split('/').at(-1) ?? '');
    return Promise.resolve(list ? page : runOf(id)) as never;
  });
}
