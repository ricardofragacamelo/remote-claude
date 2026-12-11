import type { RunFilters } from '../types/workflow';

/** The keys of the workflows' cache — one place, so a change invalidates what it must (S-185). */
export const workflowKeys = {
  all: ['workflows'] as const,
  list: () => ['workflows', 'list'] as const,
  detail: (id: string) => ['workflows', 'detail', id] as const,
  version: (id: string, version: number) => ['workflows', 'version', id, version] as const,
  runs: () => ['workflows', 'runs'] as const,
  runList: (filters: RunFilters) => ['workflows', 'runs', 'list', filters] as const,
  run: (id: string) => ['workflows', 'runs', 'one', id] as const,
  runText: (id: string) => ['workflows', 'runs', 'text', id] as const,
  runLog: (id: string, name: string) => ['workflows', 'runs', 'log', id, name] as const,
  runDiff: (id: string, item: number | null) => ['workflows', 'runs', 'diff', id, item] as const,
  templates: () => ['workflows', 'templates'] as const,
};
