import type { ChangeEvent, KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import type { Setting } from '../types/installation-settings';

export interface SettingValueFieldProps {
  readonly setting: Setting;
  readonly id: string;
  readonly value: string;
  readonly invalid: boolean;
  readonly describedBy: string;
  readonly disabled: boolean;
  onChange(value: string): void;
  onSubmit(): void;
}

const FIELD =
  'h-10 w-full rounded-lg border bg-background px-3 font-mono text-ui md:h-8 ' +
  'focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60';

/**
 * The value of one variable, asked for the way it is: a list for an option, a number with its bounds,
 * free text for the rest — Enter stores it. The bounds come from the backend's own schema.
 */
export function SettingValueField({
  setting,
  id,
  value,
  invalid,
  describedBy,
  disabled,
  onChange,
  onSubmit,
}: SettingValueFieldProps): React.JSX.Element {
  const { t } = useTranslation();

  // The attributes both controls share: the field, its state, and each keystroke handed up.
  const shared = {
    id,
    className: cn(FIELD, invalid ? 'border-destructive' : 'border-border'),
    value,
    disabled,
    'aria-invalid': invalid,
    'aria-describedby': describedBy,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      onChange(event.target.value);
    },
  };

  // A value outside the list — set by the environment or the command line — is kept as a choice.
  const choices = setting.options.includes(value) ? setting.options : [value, ...setting.options];
  const labelOf = (choice: string): string =>
    choice === '' ? t('installationSettings.value.empty') : choice;

  if (setting.kind === 'option') {
    return (
      <select {...shared}>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {labelOf(choice)}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      {...shared}
      inputMode={setting.kind === 'number' && setting.options.length === 0 ? 'numeric' : undefined}
      spellCheck={false}
      autoComplete="off"
      placeholder={t('installationSettings.value.empty')}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        onSubmit();
      }}
    />
  );
}
