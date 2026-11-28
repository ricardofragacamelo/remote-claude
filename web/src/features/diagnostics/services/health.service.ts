import { isDiagnosticsHealthReportPayload } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import type { HealthReport } from '../types/health';

/** An answer that is not the report the contract promises: the unexpected error, never a crash. */
function checked(payload: unknown): HealthReport {
  if (!isDiagnosticsHealthReportPayload(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'diagnostics-health-shape');
  }

  return payload;
}

/**
 * `GET /diagnostics/health` — the report, `200` even with items in `fail` (plan 18, B-28): the
 * failure is its content. Kept 30 s by the backend (`cached`).
 *
 * @throws {import('@/shared/api/errors').AppError} never a raw `Response`
 */
export async function fetchHealth(): Promise<HealthReport> {
  return checked(await api.get<unknown>('/diagnostics/health'));
}

/**
 * `POST /diagnostics/health/run` — every check again, or only the ones named.
 *
 * @throws {import('@/shared/api/errors').AppError} `RATE_LIMITED` (`scope: 'health'`) above six a
 *   minute, with `retryAfterSeconds`
 */
export async function runHealth(checks?: readonly string[]): Promise<HealthReport> {
  return checked(
    await api.post<unknown>('/diagnostics/health/run', checks === undefined ? {} : { checks }),
  );
}
