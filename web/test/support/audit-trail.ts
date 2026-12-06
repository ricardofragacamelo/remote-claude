import type { AuditInvocation, AuditInvocationStep } from '@remote-claude/contracts';

/** The id of {@link anInvocation}. */
export const AN_INVOCATION_ID = '01JF0000000000000000000001';

/**
 * What the routes of the trail answer when there is nothing in it (plan 14, F2) — for a spec that
 * mounts `/audit` for something else on the screen, and needs the trail to stay quiet and valid.
 */
export const EMPTY_SUMMARY = {
  total: 0,
  byDecision: { notAsked: 0, allowed: 0, denied: 0 },
  byOutcome: { succeeded: 0, failed: 0, interrupted: 0, refused: 0, none: 0 },
  running: 0,
  byKind: [],
  byFolder: [],
  oldestAvailable: null,
  lastPurgeAt: null,
};

/** The answer of an empty trail to `path`, or `undefined` when `path` is not a route of the trail. */
export function anEmptyTrail(path: string): unknown {
  if (path.startsWith('/audit/timeline')) {
    return { items: [], nextCursor: null, head: 'a.0.0' };
  }
  if (path.startsWith('/audit/summary')) {
    return EMPTY_SUMMARY;
  }
  if (path.startsWith('/audit/facets')) {
    return { sessions: [], kinds: [], folders: [] };
  }
  if (path.startsWith('/audit/views')) {
    return { views: [], limit: 50 };
  }
  return undefined;
}

/** An invocation as the server sends it — recorded, nobody asked, still running — unless told otherwise. */
export function aRecordedInvocation(overrides: Partial<AuditInvocation> = {}): AuditInvocation {
  return {
    id: AN_INVOCATION_ID,
    sessionId: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
    toolUseId: 'tu-1',
    kind: 'shell',
    label: { messageKey: 'sessions.tool.bash', params: { command: 'pnpm test' } },
    subject: { command: 'pnpm test' },
    origin: { engine: 'claude', native: 'Bash' },
    input: { command: 'pnpm test' },
    at: '2026-12-05T10:00:00.000Z',
    folder: '/srv/app',
    folderRecorded: true,
    conversation: { engine: 'claude', id: 'c-1' },
    promptId: 'p-1',
    decision: {
      state: 'notAsked',
      auto: null,
      ruleId: null,
      scope: null,
      resolvedFrom: null,
      deviceId: null,
      at: null,
    },
    outcome: { state: 'running', durationMs: null, exitCode: null, at: null },
    partial: false,
    traceId: 't-1',
    ...overrides,
  };
}

/** A line of an invocation's story. */
export function aStep(overrides: Partial<AuditInvocationStep> = {}): AuditInvocationStep {
  return {
    entryId: '01JF0000000000000000000002',
    step: 'recorded',
    at: '2026-12-05T10:00:00.000Z',
    traceId: null,
    answeredByYou: false,
    deviceId: null,
    deviceName: null,
    ip: null,
    scope: null,
    resolvedFrom: null,
    ruleId: null,
    auto: null,
    outcome: null,
    ...overrides,
  };
}

/** One invocation of the trail as the timeline sends it — a failed `pnpm test`, allowed by hand, now. */
export function anInvocation(overrides: Partial<AuditInvocation> = {}): AuditInvocation {
  const now = new Date().toISOString();
  return aRecordedInvocation({
    at: now,
    decision: {
      state: 'allowed',
      auto: false,
      ruleId: null,
      scope: 'once',
      resolvedFrom: 'web',
      deviceId: null,
      at: now,
    },
    outcome: { state: 'failed', durationMs: 1200, exitCode: 1, at: now },
    traceId: 'trace-1',
    ...overrides,
  });
}
