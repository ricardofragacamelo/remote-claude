import type { TFunction } from 'i18next';

import type { SettingTextField } from '@/features/installation-settings';

/**
 * The texts of Claude's own variables on the "Environment variables" section (ADR-033), from this
 * extension's namespace — each field a literal prefix, so `pnpm i18n:check` sees what it reads.
 */
export function claudeEnvText(field: SettingTextField, id: string, t: TFunction): string {
  switch (field) {
    case 'name':
      return t(`engines.claude.envName.${id}`);
    case 'help':
      return t(`engines.claude.envHelp.${id}`);
    case 'impact':
      return t(`engines.claude.envImpact.${id}`);
    case 'group':
      return t(`engines.claude.envGroup.${id}`);
    case 'groupHelp':
      return t(`engines.claude.envGroupHelp.${id}`);
  }
}
