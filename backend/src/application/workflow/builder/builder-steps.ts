import { isRecord } from '@domain/shared';
import type { IssuePath } from '@domain/workflow';
import type { WorkflowCheckResult } from '../validate-workflow';

/** The structure a text says, when it read as a map. */
type Raw = Readonly<Record<string, unknown>> | null;

/** Where the step [name] is in [raw] — at the top, or inside a group —, or `null` (plan 41, S-11). */
export function stepPathIn(raw: Raw, name: string): IssuePath | null {
  const steps = raw?.['steps'];
  if (!isRecord(steps)) {
    return null;
  }
  if (Object.hasOwn(steps, name)) {
    return ['steps', name];
  }
  for (const [group, step] of Object.entries(steps)) {
    const inside = isRecord(step) ? stepPathIn(step, name) : null;
    if (inside !== null) {
      return ['steps', group, ...inside];
    }
  }
  return null;
}

/** The step a request is about: its name, and its part of the text. */
export interface FocusedStep {
  readonly name: string;
  readonly excerpt: string;
}

/** The step [name] of [text], with its lines — `null` when the text does not have it. */
export function focusedStep(
  text: string,
  check: Pick<WorkflowCheckResult, 'raw' | 'span'>,
  name: string,
): FocusedStep | null {
  const path = stepPathIn(check.raw, name);
  const span = path === null ? null : (check.span?.(path) ?? null);
  return span === null
    ? null
    : {
        name,
        excerpt: text
          .split('\n')
          .slice(span.start - 1, span.end)
          .join('\n'),
      };
}
