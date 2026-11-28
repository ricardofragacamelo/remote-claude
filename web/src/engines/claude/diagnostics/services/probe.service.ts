import { isDiagnosticsProbeOutcomePayload } from '@remote-claude/contracts';
import type { DiagnosticsProbeOutcomePayload } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';

/**
 * `POST /engines/claude/diagnostics/probe` — the active probe (plan 18, B-26, D-14): one real minimal
 * prompt, which spends quota. For an operator, one at a time (`409`), paced (`429`).
 *
 * @throws {import('@/shared/api/errors').AppError} `FORBIDDEN`, `CONFLICT`, `RATE_LIMITED`,
 *   `SERVICE_UNAVAILABLE` — never a raw `Response`
 */
export async function runProbe(): Promise<DiagnosticsProbeOutcomePayload> {
  const payload = await api.post<unknown>('/engines/claude/diagnostics/probe', {});

  if (!isDiagnosticsProbeOutcomePayload(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'claude-probe-shape');
  }

  return payload;
}
