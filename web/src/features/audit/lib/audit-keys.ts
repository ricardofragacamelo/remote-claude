/**
 * The keys of the trail in the cache, in one place (docs/architecture/web/04-state-and-data.md):
 * hierarchical, so a new line of the trail invalidates every reading of it at once.
 */
export const auditKeys = {
  all: () => ['audit'] as const,
  timeline: (query: string) => ['audit', 'timeline', query] as const,
  summary: (query: string) => ['audit', 'summary', query] as const,
  facets: (query: string) => ['audit', 'facets', query] as const,
  invocation: (id: string) => ['audit', 'invocation', id] as const,
  event: (id: string) => ['audit', 'event', id] as const,
  diff: (id: string) => ['audit', 'diff', id] as const,
  toolUse: (sessionId: string, toolUseId: string) =>
    ['audit', 'toolUse', sessionId, toolUseId] as const,
  views: () => ['audit', 'views'] as const,
};
