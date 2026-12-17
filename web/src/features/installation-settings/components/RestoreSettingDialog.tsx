import { useTranslation } from 'react-i18next';

import { ConfirmFooterButtons } from '@/shared/components/ConfirmFooterButtons';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type { Setting } from '../types/installation-settings';
import { useValueText } from './SettingCurrentValue';

export interface RestoreSettingDialogProps {
  readonly open: boolean;
  readonly setting: Setting;
  readonly name: string;
  readonly busy: boolean;
  onCancel(): void;
  onConfirm(): void;
}

/**
 * "Restore default" asks first, and says what comes back — the environment's value or the code's —
 * and when (S-94).
 */
export function RestoreSettingDialog({
  open,
  setting,
  name,
  busy,
  onCancel,
  onConfirm,
}: RestoreSettingDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const text = useValueText();
  const back = setting.commandLineValue ?? setting.environmentValue;

  return (
    <DialogFrame
      open={open}
      onClose={onCancel}
      title={t('installationSettings.restore.title', { name })}
      description={t('installationSettings.restore.description', { value: text(back, setting) })}
      footer={
        <ConfirmFooterButtons
          keys={{
            cancel: 'installationSettings.restore.cancel',
            confirm: 'installationSettings.restore.confirm',
            busy: 'installationSettings.restore.busy',
          }}
          busy={busy}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      }
    >
      <p className="text-ui-sm text-muted-foreground">
        {t(`installationSettings.restoreWhen.${setting.apply}`)}
      </p>
    </DialogFrame>
  );
}
