import { useState } from 'react';

import type { Setting } from '../types/installation-settings';

/** What the field starts with: the stored value, else the one in force, else the code's default. */
export function initialDraft(setting: Setting): string {
  return setting.storedValue ?? setting.effectiveValue ?? setting.codeDefault ?? '';
}

/** The value being typed, and whether it differs from what the field started with. */
export interface SettingDraft {
  readonly value: string;
  set(value: string): void;
  readonly dirty: boolean;
}

/**
 * The text in a field, kept while the person types — and replaced by what is there now whenever the
 * variable changes underneath, unless the person still has something of their own in it (S-95).
 * Derived during render, as React recommends for state that follows a prop.
 */
export function useSettingDraft(setting: Setting): SettingDraft {
  const initial = initialDraft(setting);
  const [value, setValue] = useState(initial);
  const [base, setBase] = useState(initial);

  if (base !== initial) {
    setBase(initial);
    if (value === base) {
      setValue(initial);
    }
  }

  return { value, set: setValue, dirty: value.trim() !== initial };
}
