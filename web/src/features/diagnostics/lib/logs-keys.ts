/**
 * The keys of what the logs screen keeps in the query cache, in one place
 * (docs/architecture/web/04-state-and-data.md#chaves-hierárquicas-em-um-lugar-só).
 */
export const logsKeys = {
  all: ['diagnostics'] as const,
  capabilities: () => [...logsKeys.all, 'capabilities'] as const,
  facets: (view: string) => [...logsKeys.all, 'facets', view] as const,
  trace: (traceId: string) => [...logsKeys.all, 'trace', traceId] as const,
};

/** How often the operator's indicators read the backend's level again, wherever the person is. */
export const CAPABILITIES_POLL_MS = 60_000;
