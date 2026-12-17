import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCopy } from '@/shared/hooks/useCopy';
import type { Copy } from '@/shared/hooks/useCopy';
import { saveFile } from '@/shared/lib/download';
import { logger } from '@/shared/logging/logger';
import { buildEnvFile } from '../lib/env-file';
import type { Setting, SettingsView, SettingTexts } from '../types/installation-settings';

/**
 * The name the file is saved under — never `.env` itself: a browser refuses a name that starts with a
 * dot and saves `env.txt` instead. The dialog says to rename it.
 */
export const ENV_FILE_NAME = 'remote-claude.env';

/** The preview of the file, and what can be done with it. */
export interface EnvFile {
  readonly open: boolean;
  setOpen(open: boolean): void;
  readonly content: string;
  readonly lines: number;
  readonly copy: Copy;
  save(): void;
}

/**
 * A `.env` built from the list on screen (S-111…S-123): read again whenever the list is, so the
 * preview follows a change made while it is open. Logged with the count of variables — never a value.
 */
export function useEnvFile(
  view: SettingsView | undefined,
  textsOf: (setting: Setting) => SettingTexts,
  groupTitle: (group: { readonly id: string; readonly engine: string | null }) => string,
): EnvFile {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const content = useMemo(
    () =>
      view === undefined
        ? ''
        : buildEnvFile(view, {
            header: [
              t('installationSettings.envFile.headerTitle'),
              t('installationSettings.envFile.headerPrecedence'),
              t('installationSettings.envFile.headerSecrets'),
            ],
            groupTitle: (id, engine) => groupTitle({ id, engine }),
            settingName: (setting) => textsOf(setting).name,
            secretFill: t('installationSettings.envFile.secretFill'),
            fromCommandLine: t('installationSettings.envFile.fromCommandLine'),
            codeDefault: t('installationSettings.envFile.codeDefault'),
          }),
    [view, textsOf, groupTitle, t],
  );
  const copy = useCopy(content);

  return {
    open,
    setOpen: (next) => {
      if (next) {
        logger.debug(
          { op: 'installationSettings.envFile', variables: view?.settings.length ?? 0 },
          'environment file generated',
        );
      }
      setOpen(next);
    },
    content,
    lines: content === '' ? 0 : content.split('\n').length - 1,
    copy,
    save: () => {
      // `octet-stream`, so the browser keeps the name instead of adding `.txt` to it.
      saveFile(new Blob([content], { type: 'application/octet-stream' }), ENV_FILE_NAME);
    },
  };
}
