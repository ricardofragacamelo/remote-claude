import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { fieldOf } from '../lib/profile-form';
import type { FieldErrors, ProfileRow } from '../lib/profile-form';

/** The look of a field of the profiles form. */
export const PROFILE_FIELD =
  'h-row min-w-0 rounded-sm border border-border bg-background px-1 text-ui';

/** The message of a field's error, translated — or nothing. */
export function FieldError({
  id,
  rule,
}: {
  readonly id: string;
  readonly rule: string | undefined;
}): React.JSX.Element | null {
  const { t } = useTranslation();

  return rule === undefined ? null : (
    <p id={id} role="alert" className="text-ui-sm text-destructive">
      {t(`terminal.profileRule.${rule}`)}
    </p>
  );
}

const FIELDS = [
  { field: 'name', labelKey: 'terminal.settingsProfiles.name', code: false },
  { field: 'path', labelKey: 'terminal.settingsProfiles.path', code: true },
  { field: 'args', labelKey: 'terminal.settingsProfiles.args', code: true },
] as const;

export interface ProfileRowFieldsProps {
  readonly index: number;
  readonly row: ProfileRow;
  readonly errors: FieldErrors;
  onChange(patch: Partial<ProfileRow>): void;
  onRemove(): void;
}

/** One custom profile of the form: its name, path and arguments, each with its error beside it. */
export function ProfileRowFields({
  index,
  row,
  errors,
  onChange,
  onRemove,
}: ProfileRowFieldsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <fieldset className="flex flex-col gap-1 rounded-md border border-border p-2 md:flex-row md:flex-wrap md:items-start">
      <legend className="sr-only">
        {t('terminal.settingsProfiles.custom', { index: index + 1 })}
      </legend>
      {FIELDS.map(({ field, labelKey, code }) => {
        const rule = errors[fieldOf(index, field)];
        const inputId = `terminal-profile-${String(index)}-${field}`;
        const errorId = `${inputId}-error`;

        return (
          <div key={field} className="flex min-w-0 flex-1 flex-col gap-0.5 text-ui-sm">
            <label htmlFor={inputId}>{t(labelKey)}</label>
            <input
              id={inputId}
              className={code ? `${PROFILE_FIELD} font-code` : PROFILE_FIELD}
              value={row[field]}
              aria-invalid={rule !== undefined}
              aria-describedby={rule === undefined ? undefined : errorId}
              onChange={(event) => {
                onChange({ [field]: event.target.value });
              }}
            />
            <FieldError id={errorId} rule={rule} />
          </div>
        );
      })}
      <IconButton
        label={t('terminal.settingsProfiles.remove', { name: row.name })}
        icon={Trash2}
        className="self-end"
        onClick={onRemove}
      />
    </fieldset>
  );
}
