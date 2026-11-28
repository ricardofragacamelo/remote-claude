import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { logsKeys } from '../lib/logs-keys';
import { changeLogLevel, revertLogLevel } from '../services/logs.service';
import type { LogCapabilities, LogLevelState } from '../types/logs';

/** What the operator does with the backend's level. */
export interface BackendLogLevel {
  /** Raise or lower it — with no deadline (D-06). */
  change(level: LogLevelState['current']): void;

  /** Back to `LOG_LEVEL`. */
  revert(): void;
  readonly isPending: boolean;

  /** Why the last change was refused — the trail down, above all (`SERVICE_UNAVAILABLE`). */
  readonly error: AppError | null;
}

/**
 * Changes the backend's level in execution (plan 18, B-21, S-74): the answer is the new state, and
 * it replaces the one every indicator reads — the status bar of any screen says it at once (S-134).
 */
export function useBackendLogLevel(): BackendLogLevel {
  const client = useQueryClient();
  const settle = (state: LogLevelState): void => {
    client.setQueryData<LogCapabilities>(logsKeys.capabilities(), (current) =>
      current === undefined ? current : { ...current, logLevel: state },
    );
  };

  const change = useMutation<LogLevelState, AppError, LogLevelState['current']>({
    mutationFn: changeLogLevel,
    onSuccess: settle,
  });
  const revert = useMutation<LogLevelState, AppError>({
    mutationFn: revertLogLevel,
    onSuccess: settle,
  });

  return {
    change: (level) => {
      revert.reset();
      change.mutate(level);
    },
    revert: () => {
      change.reset();
      revert.mutate();
    },
    isPending: change.isPending || revert.isPending,
    error: change.error ?? revert.error,
  };
}
