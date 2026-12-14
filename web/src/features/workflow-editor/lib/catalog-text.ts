import type { TFunction } from 'i18next';

const ACTION_PREFIX = 'workflowAction.';
const FIELD_PREFIX = 'workflowField.';

/**
 * The text of a key of the catalogue of actions (plan 36, B-07): the backend names the key — the
 * label or the help of an action or of a field —, and its two prefixes are the only places those
 * keys live, which is what tells the check of the catalogues that each of them is used.
 */
export function catalogText(t: TFunction, key: string): string {
  if (key.startsWith(ACTION_PREFIX)) {
    return t(`workflowAction.${key.slice(ACTION_PREFIX.length)}`);
  }
  return t(`workflowField.${key.slice(FIELD_PREFIX.length)}`);
}
