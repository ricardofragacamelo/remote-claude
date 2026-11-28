import { vi } from 'vitest';
import type { MockInstance } from 'vitest';

import { api } from '@/shared/api/api';
import type { HealthItem, HealthReport } from '@/features/diagnostics/types/health';
import { logsBackend } from './logs';
import type { LogsBackend } from './logs';

export const CHECKED_AT = '2026-11-28T12:00:00.000Z';

/** One check of the report — each spec overrides what it is about. */
export function anItem(id: string, overrides: Partial<HealthItem> = {}): HealthItem {
  return {
    id,
    category: 'server',
    status: 'ok',
    messageKey: 'diagnostics.check.gateway',
    params: { connections: 2 },
    durationMs: 3,
    ...overrides,
  };
}

/** The report of a run. */
export function aReport(
  items: readonly HealthItem[],
  overrides: Partial<HealthReport> = {},
): HealthReport {
  return {
    status: 'ok',
    checkedAt: CHECKED_AT,
    cached: false,
    traceId: 'trace-health-1',
    items,
    ...overrides,
  };
}

/** What the health backend answers, besides the logs and the frame. */
export interface HealthBackend extends LogsBackend {
  health?(): Promise<unknown>;
}

/**
 * `api.get`, answering the health screen — the report, the capabilities, the frame, `GET /engines`
 * —, and anything else a spec answers itself.
 */
export function healthBackend(backend: HealthBackend = {}): MockInstance<typeof api.get> {
  return logsBackend({
    ...backend,
    other: (path) =>
      backend.other?.(path) ??
      (path === '/diagnostics/health'
        ? (backend.health?.() ?? Promise.resolve(aReport([anItem('gateway')])))
        : undefined),
  });
}

/** `api.post`, answering the runs and the probe with what the spec says. */
export function healthRuns(
  answer: (path: string, body: unknown) => Promise<unknown>,
): MockInstance<typeof api.post> {
  return vi
    .spyOn(api, 'post')
    .mockImplementation((path: string, body: unknown) => answer(path, body));
}
