import { useMutation } from '@tanstack/react-query';
import type { DiagnosticsProbeOutcomePayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { runProbe } from '../services/probe.service';

/** The probe, its result and why it did not run. */
export interface Probe {
  run(): void;
  readonly running: boolean;
  readonly outcome: DiagnosticsProbeOutcomePayload | null;
  readonly error: AppError | null;
}

/** The active probe of Claude, on a click (plan 18, B-26). */
export function useProbe(): Probe {
  const mutation = useMutation<DiagnosticsProbeOutcomePayload, AppError, void>({
    mutationFn: () => runProbe(),
  });

  return {
    run: () => {
      mutation.mutate();
    },
    running: mutation.isPending,
    outcome: mutation.data ?? null,
    error: mutation.error,
  };
}
