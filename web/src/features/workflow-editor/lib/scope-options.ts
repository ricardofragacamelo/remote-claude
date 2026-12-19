import type { WorkflowScopeItem } from '@remote-claude/contracts';

/** The groups of what a step may read, in the order the screen shows them (plan 42, D-03, D-17). */
export const SCOPE_GROUPS = ['inputs', 'steps', 'maybe', 'batch', 'run', 'trigger'] as const;

export type ScopeGroup = (typeof SCOPE_GROUPS)[number];

/** One value a field may insert: the template, and what the screen says of it. */
export interface ScopeOption {
  /** The template to insert, braces included: `{{ steps.check.output.ok }}`. */
  readonly value: string;
  readonly expression: string;
  readonly group: ScopeGroup;
  readonly type: string;
  /** The author's words, or the product's translated — `null` when neither says anything. */
  readonly description: string | null;
  /** An example of the value, as JSON text. */
  readonly example: string | null;
}

/** The template that reads [expression]. */
export function templateOf(expression: string): string {
  return `{{ ${expression} }}`;
}

/** A group the backend may add later, read as the run's — drawn, never lost. */
function groupOf(group: string): ScopeGroup {
  return (SCOPE_GROUPS as readonly string[]).includes(group) ? (group as ScopeGroup) : 'run';
}

/** The prefix of the product's words for a value of the scope (`workflow.scope.runId`). */
const SCOPE_PREFIX = 'workflow.scope.';

/** What the product says of a value of its own — its key under the scope's prefix, translated. */
export function productText(key: string | null, t: (key: string) => string): string | null {
  if (key?.startsWith(SCOPE_PREFIX) !== true) {
    return null;
  }
  return t(`workflow.scope.${key.slice(SCOPE_PREFIX.length)}`);
}

/**
 * What the backend says a step may read (plan 42, B-09), as the options of a field — the product's
 * own values explained by [translate] of their key.
 */
export function optionsOf(
  items: readonly WorkflowScopeItem[],
  translate: (key: string) => string,
): ScopeOption[] {
  return items.map((item) => ({
    value: templateOf(item.expression),
    expression: item.expression,
    group: groupOf(item.group),
    type: item.type,
    description: item.description ?? productText(item.messageKey, translate),
    example: item.example,
  }));
}

/**
 * The options a field had before the scope of the backend (ADR-035): the outputs of the steps
 * before and the inputs — what the fields offer while the scope is on its way, or did not come.
 */
export function clientOptions(before: readonly string[], inputs: readonly string[]): ScopeOption[] {
  const option = (expression: string, group: ScopeGroup): ScopeOption => ({
    value: templateOf(expression),
    expression,
    group,
    type: 'any',
    description: null,
    example: null,
  });
  return [
    ...inputs.map((input) => option(`inputs.${input}`, 'inputs')),
    ...before.map((step) => option(`steps.${step}.output`, 'steps')),
  ];
}

/** [options] by group, in the order of the screen, the empty groups left out. */
export function groupedOptions(
  options: readonly ScopeOption[],
): { readonly group: ScopeGroup; readonly options: readonly ScopeOption[] }[] {
  return SCOPE_GROUPS.map((group) => ({
    group,
    options: options.filter((option) => option.group === group),
  })).filter((entry) => entry.options.length > 0);
}
