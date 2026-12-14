import { parseExpression } from './template';
import { valuesAt } from './value-path';

/**
 * The batches of a loop as read from its `items` (plan 34, B-06) — shared by the engine and by the
 * dry-run of plan 36, which expands them the same way.
 */

/** The longest label a batch keeps — a longer text is cut, as the record keeps it. */
const LABEL_MAX = 2_000;

/** The roots whose values a person wrote — a list from them is the person's (D-07). */
const PERSON_ROOTS = new Set(['inputs', 'trigger']);

/** What a value of a list reads as, as the label of its batch. */
export function labelOf(value: unknown): string {
  if (typeof value === 'string') {
    return value.slice(0, LABEL_MAX);
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Readonly<Record<string, unknown>>;
    const named = record['label'] ?? record['title'] ?? record['name'];
    if (typeof named === 'string') {
      return named.slice(0, LABEL_MAX);
    }
  }
  return JSON.stringify(value).slice(0, LABEL_MAX);
}

/** The list an `items` template reads, and whether a person wrote it — or why it is not a list. */
export function listOf(
  template: string,
  scope: Readonly<Record<string, unknown>>,
): { readonly values: readonly unknown[]; readonly person: boolean } | { readonly path: string } {
  const inner = /^\s*\{\{([\s\S]*)\}\}\s*$/.exec(template)?.[1];
  const parsed = inner === undefined ? null : parseExpression(inner);
  if (parsed === null || 'messageKey' in parsed) {
    return { path: template.trim() };
  }
  const [value] = valuesAt(scope, parsed.path);
  const root = parsed.path[0];
  const person = root?.kind === 'field' && PERSON_ROOTS.has(root.name);
  return Array.isArray(value) ? { values: value, person } : { path: inner?.trim() ?? '' };
}
