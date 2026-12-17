import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useRegistry } from '@/shared/hooks/useRegistry';
import { groupTexts, settingTexts } from '../lib/setting-texts';
import type { EngineTextLookup } from '../lib/setting-texts';
import { engineSettingTexts } from '../store/engine-setting-texts';
import type { SettingTexts } from '../types/installation-settings';

type Target = { readonly id: string; readonly engine: string | null };

/** The texts of the variables and groups, in the language on screen — an engine's from its own. */
export interface SettingTextsOf {
  setting(target: Target): SettingTexts;
  group(target: Target): SettingTexts;
}

export function useSettingTexts(): SettingTextsOf {
  const { t } = useTranslation();
  const engines = useRegistry(engineSettingTexts);
  const lookup: EngineTextLookup = useCallback(
    (engine) => engines.find((entry) => entry.id === engine)?.textOf,
    [engines],
  );

  return {
    setting: useCallback((target) => settingTexts(target, t, lookup), [t, lookup]),
    group: useCallback((target) => groupTexts(target, t, lookup), [t, lookup]),
  };
}
