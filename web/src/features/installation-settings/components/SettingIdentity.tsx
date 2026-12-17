import { Check, Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { InfoTip } from '@/shared/components/InfoTip';
import { useCopy } from '@/shared/hooks/useCopy';
import type { Setting, SettingTexts } from '../types/installation-settings';
import { SettingBadges } from './SettingBadges';

export interface SettingIdentityProps {
  readonly setting: Setting;
  readonly texts: SettingTexts;
  readonly nameId: string;
}

/**
 * Who a variable is: its friendly name with the help beside it — what it is for, what it does to the
 * system, when a change takes effect —, the variable itself to copy, the help in a line or two, and
 * its badges (S-83, S-109, S-110).
 */
export function SettingIdentity({
  setting,
  texts,
  nameId,
}: SettingIdentityProps): React.JSX.Element {
  const { t } = useTranslation();
  const copy = useCopy(setting.key);
  const sections = [
    { heading: t('installationSettings.tip.what'), body: texts.help },
    { heading: t('installationSettings.tip.impact'), body: texts.impact },
    {
      heading: t('installationSettings.tip.when'),
      body: t(`installationSettings.applyHelp.${setting.apply}`),
    },
    ...(setting.fileReason === null
      ? []
      : [
          {
            heading: t('installationSettings.tip.why'),
            body: t(`installationSettings.fileReason.${setting.fileReason}`),
          },
        ]),
  ];

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <h4 id={nameId} className="text-ui font-ui-strong">
          {texts.name}
        </h4>
        <InfoTip
          label={t('installationSettings.tip.label', { name: texts.name })}
          sections={sections}
        />
      </div>
      <div className="flex items-center gap-1">
        <code className="truncate rounded bg-muted px-1.5 py-0.5 font-mono text-ui-xs text-muted-foreground">
          {setting.key}
        </code>
        <IconButton
          label={
            copy.state === 'copied'
              ? t('installationSettings.row.keyCopied')
              : t('installationSettings.row.copyKey', { key: setting.key })
          }
          icon={copy.state === 'copied' ? Check : Copy}
          className="size-touch md:size-6"
          onClick={() => {
            copy.copy();
          }}
        />
      </div>
      <p className="line-clamp-2 text-ui-sm text-muted-foreground">{texts.help}</p>
      <SettingBadges setting={setting} />
    </div>
  );
}
