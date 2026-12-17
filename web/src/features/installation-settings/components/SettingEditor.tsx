import { CircleCheck, RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { useSettingChange } from '../hooks/useSettingChange';
import { useSettingDraft } from '../hooks/useSettingDraft';
import { settingErrorText } from '../lib/setting-error';
import type { Setting } from '../types/installation-settings';
import { RestoreSettingDialog } from './RestoreSettingDialog';
import { SettingValueField } from './SettingValueField';

export interface SettingEditorProps {
  readonly setting: Setting;
  readonly name: string;
  readonly nameId: string;
}

/**
 * Changing one variable: the field, "Save" while it differs, "Restore default" when the screen stored
 * a value, and — said where the field is — that it was stored and when it takes effect, or why it was
 * refused (S-92, S-93, S-95, S-96, S-97).
 */
export function SettingEditor({ setting, name, nameId }: SettingEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const draft = useSettingDraft(setting);
  const change = useSettingChange(setting);
  const [confirming, setConfirming] = useState(false);
  const fieldId = `${nameId}-field`;
  const messageId = `${nameId}-message`;
  const save = (): void => {
    if (draft.dirty) change.save(draft.value);
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="sr-only">
        {t('installationSettings.row.valueOf', { name })}
      </label>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <SettingValueField
            setting={setting}
            id={fieldId}
            value={draft.value}
            invalid={change.error !== null}
            describedBy={messageId}
            disabled={change.isPending}
            onChange={(value) => {
              change.clear();
              draft.set(value);
            }}
            onSubmit={save}
          />
        </div>
        <Button size="sm" disabled={!draft.dirty || change.isPending} onClick={save}>
          <Save className="size-4" aria-hidden />
          {change.isPending
            ? t('installationSettings.row.saving')
            : t('installationSettings.row.save')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {setting.revision !== '0' && (
          <Button
            size="sm"
            variant="outline"
            disabled={change.isPending}
            aria-label={t('installationSettings.row.restoreLabel', { name })}
            onClick={() => {
              setConfirming(true);
            }}
          >
            <RotateCcw className="size-4" aria-hidden />
            {t('installationSettings.row.restore')}
          </Button>
        )}
      </div>
      <p id={messageId} aria-live="polite" className="min-h-4 text-ui-xs">
        {change.error !== null && (
          <span className="text-destructive">{settingErrorText(change.error, t)}</span>
        )}
        {change.error === null && change.saved !== null && (
          <span className="inline-flex items-center gap-1 text-success">
            <CircleCheck className="size-3.5" aria-hidden />
            {t(
              `installationSettings.saved.${change.saved.revision === '0' ? 'restored' : change.saved.apply}`,
            )}
          </span>
        )}
      </p>
      <RestoreSettingDialog
        open={confirming}
        setting={setting}
        name={name}
        busy={change.isPending}
        onCancel={() => {
          setConfirming(false);
        }}
        onConfirm={() => {
          setConfirming(false);
          change.restore();
        }}
      />
    </div>
  );
}
