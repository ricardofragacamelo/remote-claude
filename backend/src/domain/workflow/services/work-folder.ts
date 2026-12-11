import type { WorkflowDefinition } from '../value-objects/workflow-definition.value-object';
import { stepPlaces } from './step-index';
import { interpolate, pathsRead } from './template';

/** Whether [path] has a value in [inputs] — the only thing a run has when it is admitted. */
function given(inputs: unknown, path: readonly string[]): boolean {
  const [root, ...rest] = path;
  let value: unknown = inputs;
  for (const name of rest) {
    value =
      typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)[name]
        : undefined;
  }
  return root === 'inputs' && value !== undefined && value !== null && value !== '';
}

/**
 * The folder the first step that names one works in — the preflight's, or the first session's —, read
 * with what the run knows when it is admitted (its inputs). `null` when no step says a folder it can
 * read yet: one that reads what only a later step knows (`{{ steps.… }}`).
 */
export function firstFolderOf(
  definition: WorkflowDefinition,
  scope: { readonly inputs: Readonly<Record<string, unknown>> },
): string | null {
  const raw = [...stepPlaces(definition).values()]
    .map(({ step }) => step.fields['workspace'])
    .find((value): value is string => typeof value === 'string');
  if (raw === undefined || !pathsRead(raw).every((path) => given(scope.inputs, path))) {
    return null;
  }
  return interpolate(raw, scope);
}

/** The folder of the work of a run (plan 34, B-20): {@link firstFolderOf}, when it writes `git`. */
export function workFolderOf(
  definition: WorkflowDefinition,
  scope: { readonly inputs: Readonly<Record<string, unknown>> },
): string | null {
  return definition.git === null ? null : firstFolderOf(definition, scope);
}
