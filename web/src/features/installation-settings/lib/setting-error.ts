import type { TFunction } from 'i18next';

import type { AppError } from '@/shared/api/errors';

const RULES = ['format', 'min', 'max', 'option', 'relation'] as const;
type Rule = (typeof RULES)[number];

const isRule = (value: unknown): value is Rule => RULES.includes(value as Rule);

/**
 * Why a value was refused, in words the field can show: the validator's rule with its bound or the
 * other variable (`INSTALLATION_SETTING_INVALID`), or the error's own message for anything else —
 * another change first, the trail down, not an operator.
 */
export function settingErrorText(error: AppError, t: TFunction): string {
  const rule = error.params['rule'];
  if (error.code === 'INSTALLATION_SETTING_INVALID' && isRule(rule)) {
    return t(`installationSettings.rule.${rule}`, {
      min: String(error.params['min'] ?? ''),
      max: String(error.params['max'] ?? ''),
      related: String(error.params['related'] ?? ''),
    });
  }
  return t(error.messageKey, error.params);
}
