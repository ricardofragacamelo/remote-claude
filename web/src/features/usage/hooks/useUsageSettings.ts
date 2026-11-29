import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { usageKeys } from '../lib/usage-keys';
import { browserZone } from '../lib/usage-period';
import { fetchUsageSettings, saveUsageSettings } from '../services/usage.service';
import type { UsageRate, UsageSettings } from '../types/usage';
import { invalidateUsageReads, useUsageRead } from './usage-read';

/** The usage settings of the user, and the way to change them. */
export interface UsageSettingsState {
  /**
   * The zone the days are cut in: the user's, the browser's while the first visit records it — or
   * when the settings cannot be read, so the screen still works —, `null` only while they load.
   */
  readonly timeZone: string | null;
  readonly rate: UsageRate | null;
  readonly isSaving: boolean;

  /** Why the last save was refused — `usage.error.timeZoneUnknown` above all. */
  readonly saveError: AppError | null;

  /** Records the zone and the rate; `onSaved` once the server took them. */
  save(
    next: { readonly timeZone: string; readonly rate: UsageRate | null },
    onSaved?: () => void,
  ): void;
}

/**
 * The zone and the manual rate of the user (plan 16, B-13, D-04, D-05). A user with no zone yet gets
 * the browser's, recorded on the first visit — once per page, never on every render.
 */
export function useUsageSettings(): UsageSettingsState {
  const client = useQueryClient();
  const read = useUsageRead<UsageSettings>(usageKeys.settings(), fetchUsageSettings);
  const recorded = useRef(false);
  const mutation = useMutation<
    UsageSettings,
    AppError,
    { readonly timeZone: string; readonly rate: UsageRate | null }
  >({
    mutationFn: saveUsageSettings,
    onSuccess: (saved) => {
      client.setQueryData(usageKeys.settings(), saved);
      // Every read was cut in the old zone.
      void invalidateUsageReads(client);
    },
  });
  const { mutate } = mutation;
  const settings = read.data;

  useEffect(() => {
    if (settings?.timeZone !== null || recorded.current) {
      return;
    }

    recorded.current = true;
    const timeZone = browserZone();
    logger.info({ op: 'usage.settings', timeZone }, 'first visit records the browser zone');
    mutate({ timeZone, rate: settings.rate });
  }, [settings, mutate]);

  const loading = read.isLoading && settings === undefined;

  return {
    timeZone: loading ? null : (settings?.timeZone ?? browserZone()),
    rate: settings?.rate ?? null,
    isSaving: mutation.isPending,
    saveError: mutation.error,
    save: (next, onSaved) => {
      mutation.mutate(next, { onSuccess: () => onSaved?.() });
    },
  };
}
