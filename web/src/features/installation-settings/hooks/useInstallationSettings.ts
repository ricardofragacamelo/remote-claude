import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { installationSettingsKeys } from '../lib/installation-settings-keys';
import { fetchInstallationSettings } from '../services/installation-settings.service';
import type { SettingsView } from '../types/installation-settings';

/** The section's list — every variable, read once and again after each change. */
export function useInstallationSettings(): UseQueryResult<SettingsView, AppError> {
  return useQuery<SettingsView, AppError>({
    queryKey: installationSettingsKeys.all(),
    queryFn: fetchInstallationSettings,
  });
}
