import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { installationSettingsKeys } from '../lib/installation-settings-keys';
import {
  changeInstallationSetting,
  resetInstallationSetting,
} from '../services/installation-settings.service';
import type { Setting } from '../types/installation-settings';

/** What the person does with one variable. */
export interface SettingChange {
  save(value: string): void;
  restore(): void;
  readonly isPending: boolean;
  /** Why the last change was refused — the validator, another change first, the trail down. */
  readonly error: AppError | null;
  /** The last change was stored: what it now is. */
  readonly saved: Setting | null;
  clear(): void;
}

/**
 * Stores a value of one variable or restores the environment's, naming the revision on screen. The
 * list is read again after every answer — a refusal by another change first (`412`) included, so the
 * person sees what is there now and still has what they typed.
 */
export function useSettingChange(setting: Setting): SettingChange {
  const client = useQueryClient();
  const reload = (): Promise<void> =>
    client.invalidateQueries({ queryKey: installationSettingsKeys.all() });

  const save = useMutation<Setting, AppError, string>({
    mutationFn: (value) => changeInstallationSetting(setting.key, value, setting.revision),
    onSettled: reload,
  });
  const restore = useMutation<Setting, AppError>({
    mutationFn: () => resetInstallationSetting(setting.key, setting.revision),
    onSettled: reload,
  });
  const busy = save.isPending || restore.isPending;

  return {
    save: (value) => {
      if (busy) return;
      restore.reset();
      save.mutate(value);
    },
    restore: () => {
      if (busy) return;
      save.reset();
      restore.mutate();
    },
    isPending: busy,
    error: save.error ?? restore.error,
    saved: save.data ?? restore.data ?? null,
    clear: () => {
      save.reset();
      restore.reset();
    },
  };
}
