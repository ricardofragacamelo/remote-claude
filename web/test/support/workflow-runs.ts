import { vi } from 'vitest';
import { act } from '@testing-library/react';
import type {
  WorkflowListPayload,
  WorkflowRun,
  WorkflowRunControlPayload,
  WorkflowRunError,
  WorkflowRunFlowPayload,
  WorkflowRunItem,
  WorkflowRunRemediation,
  WorkflowRunStep,
  WorkflowRunSummary,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import type { LiveSocket } from './live-socket';

/**
 * The runs of workflows as the contract carries them, a backend in memory that answers their routes,
 * and the frames of the live watch — for the integration specs of the runs, the panel of one and
 * what points at them (plan 32, F7).
 */

/** When the runs of these specs started — an hour ago, so every period but none holds them. */
const STARTED = new Date(Date.now() - 3_600_000).toISOString();

/** The folder the sessions of the runs work in. */
export const RUN_FOLDER = '/srv/projects/app';

/** A refusal of the backend, as `api.ts` hands it over. */
export function aRefusal(
  code = 'INTERNAL_ERROR',
  messageKey = 'common.error.unexpected',
): AppError {
  return new AppError(code, messageKey, 'trace-wf-1');
}

/** One run of a list. */
export function aRunSummary(
  id: string,
  overrides: Partial<WorkflowRunSummary> = {},
): WorkflowRunSummary {
  return {
    id,
    workflowId: 'wf-review',
    workflowName: 'Review',
    version: 1,
    status: 'running',
    trigger: 'manual',
    startedAt: STARTED,
    finishedAt: null,
    cost: { amount: '0.40', unit: 'usd', budget: null },
    position: {
      step: 'review',
      seq: 1,
      item: null,
      attempt: 1,
      since: STARTED,
    },
    origin: 'native',
    sessions: 1,
    durationMs: 65_000,
    ...overrides,
  };
}

/** An error of a step, open with two remediations. */
export function aStepError(overrides: Partial<WorkflowRunError> = {}): WorkflowRunError {
  return {
    kind: 'sessionFailed',
    messageKey: 'common.error.unexpected',
    params: {},
    details: null,
    log: null,
    diagnosis: null,
    remediations: ['retry', 'stop'],
    open: true,
    ...overrides,
  };
}

/** One entry of a timeline, with nothing in it unless said. */
export function aRunStep(seq: number, overrides: Partial<WorkflowRunStep> = {}): WorkflowRunStep {
  return {
    seq,
    step: `step-${String(seq)}`,
    action: 'session.start',
    item: null,
    visit: 1,
    attempt: 1,
    status: 'succeeded',
    startedAt: STARTED,
    finishedAt: null,
    durationMs: 1_000,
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

/** The session a step opened, in [folder]. */
export function aStepSession(
  id: string,
  folder: string | null = RUN_FOLDER,
): NonNullable<WorkflowRunStep['session']> {
  return { id, conversation: null, title: null, workspace: folder };
}

/** A remediation or a control applied. */
export function aRemediation(
  action: string,
  overrides: Partial<WorkflowRunRemediation> = {},
): WorkflowRunRemediation {
  return {
    at: '2026-12-06T12:00:00.000Z',
    errorSeq: 1,
    action,
    text: null,
    by: 'user-1',
    from: 'web',
    outcome: 'applied',
    ...overrides,
  };
}

/** One run, whole, as `GET /workflow-runs/:id` answers it. */
export function aRun(id: string, overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  const head = aRunSummary(id);
  return {
    format: 'remote-claude/run@1',
    id,
    workflow: {
      id: head.workflowId,
      name: head.workflowName,
      version: 1,
      hash: 'sha256:abc',
    },
    trigger: {
      on: 'manual',
      by: 'user-1',
      from: 'web',
      at: STARTED,
      eventId: null,
      data: {},
    },
    inputs: {},
    status: 'running',
    position: head.position,
    startedAt: STARTED,
    finishedAt: null,
    durationMs: head.durationMs,
    cost: head.cost,
    sessions: 1,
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
    summary: null,
    counts: { steps: 0, decisions: 0, remediations: 0, errors: 0 },
    steps: [],
    decisions: [],
    remediations: [],
    origin: 'native',
    ...overrides,
  };
}

/** The workflows a filter offers, by id and name. */
export function aWorkflowList(...names: [string, string][]): WorkflowListPayload {
  return {
    items: names.map(([id, name]) => ({
      id,
      name,
      trigger: 'manual',
      latestVersion: 1,
      activeVersion: 1,
      valid: true,
      activeValid: true,
      lastRun: null,
      updatedAt: STARTED,
    })),
    paused: false,
    held: 0,
  };
}

/** A promise that never settles — a request still on its way. */
export const NEVER: Promise<never> = new Promise<never>(() => undefined);

export interface RunsBackendOptions {
  /** Every run the lists hold — filtered by the query, as the backend filters. */
  readonly runs?: readonly WorkflowRunSummary[] | AppError | 'never';
  /** The runs open in a panel, by id. */
  readonly open?: Readonly<Record<string, WorkflowRun | AppError | 'never'>>;
  readonly workflows?: WorkflowListPayload | 'never';
  /** The run@1 text of every run. */
  readonly text?: string | AppError | 'never';
  /** Any other `GET`. */
  readonly other?: (path: string) => unknown;
  /** What a log or a diff of a run answers (plan 34, B-31, B-32) — by its path. */
  readonly evidence?: (path: string) => unknown;
  /** What an export answers — a file, or a refusal (plan 33). */
  readonly exported?: { readonly name: string; readonly body: string } | AppError;
  /** What the preview and the confirmation of an import answer (plan 33). */
  readonly imports?: {
    readonly preview?: unknown;
    readonly result?: unknown;
  };
  /** The drawing of a run, by the batch asked — `null` when none is (plan 36, B-22). */
  readonly graph?: (
    runId: string,
    item: number | null,
  ) => WorkflowRunFlowPayload | AppError | 'never' | undefined;
}

function answer<T>(value: T | AppError | 'never' | undefined): Promise<T> {
  if (value === 'never' || value === undefined) {
    return NEVER;
  }
  return value instanceof AppError ? Promise.reject(value) : Promise.resolve(value);
}

function listed(runs: readonly WorkflowRunSummary[], path: string): WorkflowRunSummary[] {
  const query = new URLSearchParams(path.split('?')[1] ?? '');
  const workflowId = query.get('workflowId');
  const status = query.get('status');
  const origin = query.get('origin');
  return runs.filter(
    (run) =>
      (workflowId === null || run.workflowId === workflowId) &&
      (status === null || run.status === status) &&
      (origin === null || run.origin === origin),
  );
}

/** One run, a log or a diff of one, or any other `GET` the options answer. */
function runOrOther(options: RunsBackendOptions, path: string): Promise<unknown> {
  const drawing = graphAnswer(options, path);
  if (drawing !== null) {
    return drawing;
  }
  if (/^\/workflow-runs\/[^/]+\/(logs\/|diff)/.test(path)) {
    return answer(options.evidence?.(path) as AppError | undefined);
  }
  if (path.startsWith('/workflow-runs/')) {
    return answer(options.open?.[decodeURIComponent(path.slice('/workflow-runs/'.length))]);
  }
  const other = options.other?.(path);
  return other === undefined ? NEVER : Promise.resolve(other);
}

/** The drawing of a run, when [path] asks for one — `null` otherwise. */
function graphAnswer(options: RunsBackendOptions, path: string): Promise<unknown> | null {
  const drawing = /^\/workflow-runs\/([^/]+)\/graph(?:\?item=(\d+))?$/.exec(path);
  if (drawing === null) {
    return null;
  }
  const [, runId = '', item] = drawing;
  return answer(
    options.graph?.(decodeURIComponent(runId), item === undefined ? null : Number(item)),
  );
}

/**
 * The backend of the runs, in memory: the lists, the runs, their text, and what a control, a
 * remediation or a guidance is answered with — `respond` swaps the answer of the next ones.
 */
export function aRunsBackend(options: RunsBackendOptions = {}) {
  const posts: { path: string; body: unknown }[] = [];
  let reply: (path: string) => Promise<WorkflowRunControlPayload> = (path) =>
    Promise.resolve({
      run: aRunSummary(decodeURIComponent(path.split('/')[2] ?? '')),
      applied: true,
    });

  const get = vi.spyOn(api, 'get').mockImplementation(((path: string) => {
    if (path === '/workflows') {
      return answer(options.workflows);
    }
    if (path.startsWith('/workflow-runs?') || path === '/workflow-runs') {
      const runs = options.runs;
      return Array.isArray(runs)
        ? Promise.resolve({ items: listed(runs, path), nextCursor: null })
        : answer(runs as AppError | 'never' | undefined);
    }
    return runOrOther(options, path);
  }) as never);

  const exported = (): Promise<unknown> => {
    const file = options.exported;
    if (file instanceof AppError) {
      return Promise.reject(file);
    }
    return file === undefined
      ? NEVER
      : Promise.resolve({
          status: 200,
          blob: new Blob([file.body]),
          header: (name: string) =>
            name === 'content-disposition'
              ? `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`
              : null,
        });
  };
  const bytes = vi.spyOn(api, 'bytes').mockImplementation(((path: string) =>
    path.endsWith('/text')
      ? answer(options.text).then((text) => ({
          status: 200,
          blob: new Blob([text]),
          header: () => null,
        }))
      : path.includes('/export')
        ? exported()
        : NEVER) as never);
  const upload = vi.spyOn(api, 'upload').mockImplementation(((path: string) => {
    const reply = path.endsWith('preview=true')
      ? options.imports?.preview
      : options.imports?.result;
    return reply instanceof AppError
      ? Promise.reject(reply)
      : reply === undefined
        ? NEVER
        : Promise.resolve({
            status: path.endsWith('preview=true') ? 200 : 201,
            body: reply,
          });
  }) as never);

  vi.spyOn(api, 'post').mockImplementation(((path: string, body: unknown) => {
    posts.push({ path, body });
    return reply(path);
  }) as never);

  return {
    get,
    bytes,
    upload,
    posts,
    /** The paths of every `GET` of the lists of runs, in order. */
    listReads: () =>
      get.mock.calls
        .map(([path]) => path)
        .filter((path) => path.startsWith('/workflow-runs?') || path === '/workflow-runs'),
    respond(next: (path: string) => Promise<WorkflowRunControlPayload>) {
      reply = next;
    },
  };
}

/** A control answer the test settles when it wants — what holds the buttons while it is pending. */
export function aHeldReply(): {
  readonly reply: () => Promise<WorkflowRunControlPayload>;
  release(run?: WorkflowRunSummary): void;
  fail(error?: AppError): void;
} {
  let settle: ((run: WorkflowRunSummary) => void) | null = null;
  let refuse: ((error: AppError) => void) | null = null;
  return {
    reply: () =>
      new Promise<WorkflowRunControlPayload>((resolve, reject) => {
        settle = (run) => resolve({ run, applied: true });
        refuse = reject;
      }),
    release: (run = aRunSummary('run-1')) => settle?.(run),
    fail: (error = aRefusal()) => refuse?.(error),
  };
}

const AT = '2026-12-06T12:00:00.000Z';

/**
 * The watch of the runs on the socket, as the gateway answers it: the ack of `workflow.watch`, and
 * its events numbered from 1 by the watch.
 */
export function aWorkflowWatch(socket: LiveSocket, watchId = 'w1') {
  let seq = 0;
  const event = (type: string, payload: Record<string, unknown>): void => {
    seq += 1;
    socket.receive({
      v: 1,
      id: `evt-${watchId}-${String(seq)}`,
      kind: 'event',
      type,
      ts: AT,
      seq,
      payload: { watchId, ...payload },
    });
  };

  return {
    /** Whether the client asked for the watch. */
    asked: () => socket.lastSent('workflow.watch') !== undefined,
    /**
     * The ack of the watch — and the reading again the first one asks for (plan 37, D-64) let
     * through, so an event the test sends next lands over what was read, as on a real server.
     */
    async watching(): Promise<void> {
      socket.receive({
        v: 1,
        id: `ack-${watchId}`,
        kind: 'ack',
        type: 'workflow.watching',
        ts: AT,
        correlationId: socket.lastSent('workflow.watch')?.['id'],
        payload: { watchId },
      });
      await act(async () => {
        for (let tick = 0; tick < 5; tick += 1) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      });
    },
    runUpdated: (run: WorkflowRunSummary) => event('workflow.runUpdated', { run }),
    stepUpdated: (runId: string, step: WorkflowRunStep) =>
      event('workflow.stepUpdated', { runId, step }),
    remediationApplied: (runId: string, remediation: WorkflowRunRemediation) =>
      event('workflow.remediationApplied', { runId, remediation }),
    runImported: (run: WorkflowRunSummary) => event('workflow.runImported', { run }),
    itemUpdated: (runId: string, item: WorkflowRunItem) =>
      event('workflow.itemUpdated', { runId, item }),
  };
}

/** A batch of a run (plan 34), of the loop entry 1, waiting unless said. */
export function aBatch(index: number, overrides: Partial<WorkflowRunItem> = {}): WorkflowRunItem {
  return {
    loop: 'each',
    loopSeq: 1,
    index,
    label: `batch ${String(index + 1)}`,
    labelOrigin: 'user',
    status: 'pending',
    attempts: 0,
    visits: 0,
    startedAt: null,
    finishedAt: null,
    handoff: null,
    verification: null,
    commit: null,
    ...overrides,
  };
}

/** The handoff note of a batch, done unless said. */
export function aHandoff(
  overrides: Partial<NonNullable<WorkflowRunItem['handoff']>> = {},
): NonNullable<WorkflowRunItem['handoff']> {
  return {
    status: 'done',
    summary: 'did the batch',
    filesChanged: ['src/a.ts'],
    decisionsTaken: ['kept the old name'],
    remaining: [],
    openIssues: [],
    needsDecision: [],
    ...overrides,
  };
}
