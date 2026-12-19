import { parse } from 'yaml';
import type { WorkflowAction, WorkflowGraph, WorkflowIssue } from '@remote-claude/contracts';

import { logger } from '@/shared/logging/logger';
import { inline } from './workflow-document';

/** Where a problem is: the step — the deepest, inside a group — and the field, when it names them. */
export interface ProblemPlace {
  readonly step: string | null;
  readonly field: string | null;
}

/** The step and the field of [issue], read from its dotted path and what its message names. */
export function placeOf(issue: WorkflowIssue): ProblemPlace {
  const parts = issue.path === '' ? [] : issue.path.split('.');
  let step: string | null = null;
  let at = 0;
  while (parts[at] === 'steps' && parts[at + 1] !== undefined) {
    step = parts[at + 1] as string;
    at += 2;
  }
  const named = issue.params['field'];
  const field = typeof named === 'string' ? named : (parts[at] ?? null);
  return { step, field: step === null && field === null ? null : field };
}

/** The help of a field, and the example its action's starter gives it (plan 39, D-17). */
export interface FieldHelp {
  readonly helpKey: string;
  readonly example: string | null;
}

/** The example a starter gives [field], on one line — `null` when it gives none or does not read. */
function exampleOf(starter: string, field: string): string | null {
  try {
    const value: unknown = parse(starter);
    const example =
      typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)[field]
        : undefined;
    return example === undefined ? null : inline(example);
  } catch (error) {
    logger.warn({ op: 'workflowEditor.problems', err: error }, 'a starter did not read');
    return null;
  }
}

/** The help of the field a problem is in, from the catalogue of the step's action — `null` without. */
export function helpOf(
  place: ProblemPlace,
  graph: WorkflowGraph,
  actions: readonly WorkflowAction[],
): FieldHelp | null {
  if (place.step === null || place.field === null) {
    return null;
  }
  const actionName = graph.nodes.find((node) => node.id === place.step)?.action ?? null;
  const action = actions.find((entry) => entry.action === actionName);
  const field = action?.fields.find((entry) => entry.name === place.field);
  return action === undefined || field === undefined
    ? null
    : { helpKey: field.helpKey, example: exampleOf(action.starter, field.name) };
}

/** The kinds of correction this build applies — another one gets no button (S-08). */
const FIXES: ReadonlySet<string> = new Set([
  'addField',
  'removeField',
  'setFormat',
  // Plan 42, B-14: a step added at the end of a list, a step nobody reaches removed.
  'insertStep',
  'removeStep',
]);

/** Whether [issue] carries a correction this build applies. */
export function fixable(issue: WorkflowIssue): boolean {
  return issue.fix !== undefined && FIXES.has(issue.fix.kind);
}

/** The request the assistant gets for the problems that have no certain correction (plan 39, D-19). */
export function problemsRequest(
  issues: readonly WorkflowIssue[],
  words: (issue: WorkflowIssue) => string,
  heading: string,
): string {
  const lines = issues.map((issue) =>
    issue.line === null ? `- ${words(issue)}` : `- ${String(issue.line)}: ${words(issue)}`,
  );
  return [heading, ...lines].join('\n');
}

/** What names an issue for the screen: where, what and with what — one key per issue (S-92). */
export function issueKey(issue: WorkflowIssue): string {
  return `${issue.path}:${issue.messageKey}:${String(issue.line)}:${JSON.stringify(issue.params)}`;
}
