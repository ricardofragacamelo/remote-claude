import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { Setting } from '../types/installation-settings';

/** A value as the screen writes it: "empty" for `""`, the code's default when nothing set it. */
export function useValueText(): (value: string | null, setting: Setting) => string {
  const { t } = useTranslation();
  return (value, setting) => {
    if (value === null) {
      return setting.codeDefault === null
        ? t('installationSettings.value.unset')
        : t('installationSettings.value.codeDefault', { value: setting.codeDefault });
    }
    return value === '' ? t('installationSettings.value.empty') : value;
  };
}

/**
 * The value in force, read-only — a secret as "set" or "empty", never its value — and, under it, the
 * other sources a person compares it with.
 */
export function SettingCurrentValue({ setting }: { readonly setting: Setting }): React.JSX.Element {
  const { t } = useTranslation();
  const text = useValueText();
  const shown = setting.secret
    ? t(
        setting.secretSet === true
          ? 'installationSettings.value.secretSet'
          : 'installationSettings.value.secretEmpty',
      )
    : text(setting.effectiveValue, setting);

  return (
    <div className="flex min-h-10 items-center rounded-lg border border-dashed border-border bg-muted/40 px-3 font-mono text-ui break-all md:min-h-8">
      {shown}
    </div>
  );
}

/** The detail lines of a variable that hold now, in the order the row shows them. */
function detailLines(
  setting: Setting,
  t: TFunction,
  text: (value: string | null, setting: Setting) => string,
): string[] {
  const stored = setting.storedValue;
  const environment =
    setting.environmentValue === null
      ? t('installationSettings.value.unset')
      : text(setting.environmentValue, setting);
  const lines = [
    // The reason of a refusal at start first (S-98), then the stored value — also what another
    // person stored when a change of this one lost (S-95).
    setting.rejectedAtBoot === null
      ? null
      : t(`installationSettings.rejectedWhy.${setting.rejectedAtBoot}`),
    stored === null
      ? null
      : t('installationSettings.detail.stored', { value: text(stored, setting) }),
    stored !== null && stored !== setting.effectiveValue
      ? t('installationSettings.detail.inEffect', { value: text(setting.effectiveValue, setting) })
      : null,
    setting.commandLineValue === null
      ? null
      : t('installationSettings.detail.commandLine', {
          value: text(setting.commandLineValue, setting),
        }),
    t('installationSettings.detail.environment', { value: environment }),
    setting.codeDefault === null
      ? null
      : t('installationSettings.detail.codeDefault', { value: text(setting.codeDefault, setting) }),
    setting.min !== null && setting.max !== null
      ? t('installationSettings.detail.range', { min: setting.min, max: setting.max })
      : null,
  ];
  return lines.filter((line): line is string => line !== null);
}

/** What else a person compares the value with: the one in force, the environment's, the bounds. */
export function SettingDetails({
  setting,
}: {
  readonly setting: Setting;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const text = useValueText();
  if (setting.secret) {
    return null;
  }
  return (
    <ul className="flex flex-col gap-0.5 text-ui-xs text-muted-foreground">
      {detailLines(setting, t, text).map((line) => (
        <li key={line} className="break-all">
          {line}
        </li>
      ))}
    </ul>
  );
}
