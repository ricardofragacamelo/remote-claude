import { Lock } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import type { Setting, SettingTexts } from '../types/installation-settings';
import { SettingCurrentValue, SettingDetails } from './SettingCurrentValue';
import { SettingEditor } from './SettingEditor';
import { SettingIdentity } from './SettingIdentity';

export interface SettingRowProps {
  readonly setting: Setting;
  readonly texts: SettingTexts;
  readonly canEdit: boolean;
}

/**
 * One variable: who it is at the left, its value at the right — the field for an operator, the value
 * in force for anybody else or for a variable the environment alone sets, with why.
 */
export function SettingRow({ setting, texts, canEdit }: SettingRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const nameId = useId();
  const editable = canEdit && setting.apply !== 'file';

  return (
    <li
      aria-labelledby={nameId}
      className={cn(
        'grid gap-4 border-l-2 px-4 py-4 md:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)] md:gap-6',
        setting.revision === '0' ? 'border-l-transparent' : 'border-l-success bg-success/5',
      )}
    >
      <SettingIdentity setting={setting} texts={texts} nameId={nameId} />
      <div className="flex min-w-0 flex-col gap-2">
        {editable ? (
          <SettingEditor setting={setting} name={texts.name} nameId={nameId} />
        ) : (
          <>
            <SettingCurrentValue setting={setting} />
            <p className="inline-flex items-start gap-1 text-ui-xs text-muted-foreground">
              <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
              {setting.fileReason === null
                ? t('installationSettings.row.operatorOnly')
                : t(`installationSettings.fileReasonShort.${setting.fileReason}`)}
            </p>
          </>
        )}
        <SettingDetails setting={setting} />
      </div>
    </li>
  );
}
