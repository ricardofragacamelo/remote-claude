import type { TFunction } from 'i18next';
import type { WorkflowActionField } from '@remote-claude/contracts';

import { catalogText } from './catalog-text';

/** A word of any shape in the camelCase a key of the catalogues takes: `ask-human` → `askHuman`. */
function camel(word: string): string {
  return word.replace(/[^A-Za-z0-9]+([A-Za-z0-9])/g, (_match, letter: string) =>
    letter.toUpperCase(),
  );
}

/**
 * The id of one value of a fixed set in the catalogues: the field and the value, together —
 * `notifyOn` + `budget80` → `notifyOnBudget80`. The same value means other things in other fields.
 */
export function optionId(field: string, value: string): string {
  const tail = camel(value);
  return `${camel(field)}${tail.charAt(0).toUpperCase()}${tail.slice(1)}`;
}

/** What one value of a fixed set is called on screen. */
export function optionLabel(t: TFunction, field: string, value: string): string {
  return t(`workflowOption.${optionId(field, value)}.label`);
}

/** What choosing one value of a fixed set does. */
export function optionHelp(t: TFunction, field: string, value: string): string {
  return t(`workflowOption.${optionId(field, value)}.help`);
}

/** The label and the help of a field, from the catalogue the backend names. */
export function fieldTexts(
  t: TFunction,
  field: WorkflowActionField,
): { readonly label: string; readonly help: string } {
  return { label: catalogText(t, field.labelKey), help: catalogText(t, field.helpKey) };
}
