import { vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type {
  DiagnosticsCapabilitiesPayload,
  DiagnosticsLogFacetsPayload,
  DiagnosticsLogPagePayload,
  DiagnosticsLogTracePayload,
  LogEntry,
  LogLevelState,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { listedEngines } from './engines';
import type { LiveSocket } from './live-socket';

const AT = '2026-11-28T12:00:00.000Z';

/** A line of the backend's log, as the page serves it — each spec overrides what it is about. */
export function anEntry(seq: number, overrides: Partial<LogEntry> = {}): LogEntry {
  return {
    cursor: `e7.${String(seq)}`,
    time: new Date(Date.parse(AT) + seq * 1_000).toISOString(),
    level: 'info',
    service: 'backend',
    module: 'session',
    op: 'http.request',
    msg: `line ${String(seq)}`,
    fields: {},
    redacted: 0,
    truncated: false,
    unparsed: false,
    ...overrides,
  };
}

/** A page of lines, newest at the end, with where the buffer ends. */
export function aPage(
  entries: readonly LogEntry[],
  overrides: Partial<DiagnosticsLogPagePayload> = {},
): DiagnosticsLogPagePayload {
  return {
    entries,
    nextCursor: null,
    prevCursor: null,
    lastCursor: entries.at(-1)?.cursor ?? null,
    ...overrides,
  };
}

/** The backend's level at what it was configured with. */
export function aLevel(overrides: Partial<LogLevelState> = {}): LogLevelState {
  return {
    current: 'info',
    configured: 'info',
    elevatedSince: null,
    changedBy: null,
    ...overrides,
  };
}

/** What an operator is told about the logs. */
export function operatorCapabilities(
  overrides: Partial<DiagnosticsCapabilitiesPayload> = {},
): DiagnosticsCapabilitiesPayload {
  return {
    operator: true,
    operatorsConfigured: true,
    logLevel: aLevel(),
    buffer: { enabled: true, bytes: 1024, oldestAt: AT, startedAt: AT, evicted: 0 },
    ...overrides,
  };
}

/** What somebody who does not operate is told. */
export const NOT_OPERATOR: DiagnosticsCapabilitiesPayload = {
  operator: false,
  operatorsConfigured: true,
};

/** Facets with a count each. */
export function someFacets(
  overrides: Partial<DiagnosticsLogFacetsPayload> = {},
): DiagnosticsLogFacetsPayload {
  return {
    modules: [
      { value: 'session', count: 12 },
      { value: 'health', count: 3 },
    ],
    ops: [
      { value: 'http.request', count: 9 },
      { value: 'engine.input', count: 2 },
    ],
    levels: [
      { value: 'trace', count: 0 },
      { value: 'debug', count: 4 },
      { value: 'info', count: 10 },
      { value: 'warn', count: 1 },
      { value: 'error', count: 0 },
      { value: 'fatal', count: 0 },
    ],
    ...overrides,
  };
}

/** A failure shaped as `api.ts` hands one on. */
export function aFailure(
  code: string,
  messageKey: string,
  params: Readonly<Record<string, unknown>> = {},
): AppError {
  return new AppError(code, messageKey, 'trace-err', params);
}

/** What the logs backend answers, per route — each one overridable. */
export interface LogsBackend {
  capabilities?(): Promise<unknown>;
  page?(query: URLSearchParams): Promise<unknown>;
  facets?(query: URLSearchParams): Promise<unknown>;
  trace?(traceId: string): Promise<unknown>;

  /** Any other route a spec answers itself — first, before the frame's and the logs'. */
  other?(path: string): Promise<unknown> | undefined;
}

/** What the frame around the screen reads on its own, in its real shape. */
function frameAnswer(path: string): Promise<unknown> | undefined {
  if (path === '/workspaces/open-folders') return Promise.resolve({ folders: [] });
  if (path === '/devices') return Promise.resolve({ devices: [], pushConfigured: true });
  const engines = listedEngines(path);
  return engines === undefined ? undefined : Promise.resolve(engines);
}

/** An empty chain of `traceId` — what the backend answers for a trace it holds nothing of. */
function noTrace(traceId: string): Promise<DiagnosticsLogTracePayload> {
  return Promise.resolve({ traceId, entries: [], pairs: [] });
}

/** What each route of the logs answers, the spec's own first. */
function routesOf(
  backend: LogsBackend,
): Readonly<Record<string, (query: URLSearchParams) => Promise<unknown>>> {
  return {
    '/diagnostics/capabilities': () =>
      backend.capabilities?.() ?? Promise.resolve(operatorCapabilities()),
    '/diagnostics/logs': (query) =>
      backend.page?.(query) ?? Promise.resolve(aPage([anEntry(1), anEntry(2)])),
    '/diagnostics/logs/facets': (query) => backend.facets?.(query) ?? Promise.resolve(someFacets()),
  };
}

function logsAnswer(backend: LogsBackend, path: string): Promise<unknown> | undefined {
  const [route = '', query = ''] = path.split('?');
  const answer = routesOf(backend)[route];

  if (answer !== undefined) {
    return answer(new URLSearchParams(query));
  }

  const trace = /^\/diagnostics\/logs\/traces\/(.+)$/.exec(route);
  if (trace === null) {
    return undefined;
  }

  const traceId = decodeURIComponent(trace[1] ?? '');
  return backend.trace?.(traceId) ?? noTrace(traceId);
}

/**
 * `api.get`, answering the logs screen by route — and what the frame around it reads, in its real
 * shape. Anything else never answers.
 */
export function logsBackend(backend: LogsBackend = {}): MockInstance<typeof api.get> {
  return vi
    .spyOn(api, 'get')
    .mockImplementation(
      (path: string) =>
        backend.other?.(path) ??
        frameAnswer(path) ??
        logsAnswer(backend, path) ??
        new Promise(() => undefined),
    );
}

/** The frames of the live follow of the log, as the gateway sends them. */
export function logFollower(socket: LiveSocket) {
  return {
    asked: () => socket.lastSent('diag.logs.follow'),
    follows: () => socket.sent().filter((frame) => frame['type'] === 'diag.logs.follow'),
    unfollows: () => socket.sent().filter((frame) => frame['type'] === 'diag.logs.unfollow'),
    following(followId = 'l1') {
      socket.receive({
        v: 1,
        id: `ack-${followId}`,
        kind: 'ack',
        type: 'diag.logs.following',
        ts: AT,
        correlationId: socket.lastSent('diag.logs.follow')?.['id'],
        payload: { followId },
      });
    },
    appended(
      followId: string,
      seq: number,
      entries: readonly LogEntry[],
      extra: { lastCursor?: string; gap?: number } = {},
    ) {
      socket.receive({
        v: 1,
        id: `evt-${followId}-${String(seq)}`,
        kind: 'event',
        type: 'diag.logs.appended',
        ts: AT,
        seq,
        payload: {
          followId,
          entries,
          lastCursor: extra.lastCursor ?? entries.at(-1)?.cursor ?? 'e7.0',
          ...(extra.gap === undefined ? {} : { gap: extra.gap }),
        },
      });
    },
    reset(followId: string, seq: number, reason: 'restarted' | 'disabled') {
      socket.receive({
        v: 1,
        id: `evt-${followId}-${String(seq)}`,
        kind: 'event',
        type: 'diag.logs.reset',
        ts: AT,
        seq,
        payload: { followId, reason },
      });
    },
    refused(code: string, messageKey: string, params: Record<string, unknown> = {}) {
      socket.receive({
        v: 1,
        id: 'err-1',
        kind: 'error',
        type: 'error',
        ts: AT,
        correlationId: socket.lastSent('diag.logs.follow')?.['id'],
        payload: { code, messageKey, params },
      });
    },
  };
}
