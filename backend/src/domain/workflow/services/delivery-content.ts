import type { WorkflowStep } from '../value-objects/workflow-definition.value-object';
import type { WorkflowIssue } from '../value-objects/workflow-issue.value-object';
import { analyzeTemplate } from './template';
import { fieldNames } from './value-path';

/**
 * The fields of a session that are what the agent said (proposal D-03) — never in a notice, and in
 * a mail or a webhook only with `includeContent: true` (plan 37, D-03).
 */
export const CONTENT_FIELDS: ReadonlySet<string> = new Set([
  'text',
  'lastMessage',
  'summary',
  'details',
]);

/** Also content, for a delivery: the handoff notes of the batches (plan 34) — a session wrote them. */
const DELIVERY_CONTENT_FIELDS: ReadonlySet<string> = new Set([
  ...CONTENT_FIELDS,
  'handoff',
  'handoffs',
]);

/** The roots whose values the owner wrote — the inputs of a run, the workflow itself: never content. */
const OWNER_ROOTS: ReadonlySet<string> = new Set(['inputs', 'workflow']);

/** The filters whose result is content whatever they read — `summaries` takes the notes' summaries. */
const CONTENT_FILTERS: ReadonlySet<string> = new Set(['summaries']);

/** A path of a template that reads content, and the field that makes it content. */
export interface ContentRead {
  readonly path: string;
  readonly field: string;
}

/**
 * The content [template] reads (plan 37, B-06, S-25): every path with a content field past its root
 * — and past the step name, under `steps` — or filtered by a filter of content. What the owner wrote
 * (`inputs`, `workflow`), `run.id` and a batch's label are not content; a step merely *named*
 * `summary` is not either.
 */
export function contentRead(template: string): readonly ContentRead[] {
  const reads: ContentRead[] = [];
  for (const expression of analyzeTemplate(template).expressions) {
    const names = fieldNames(expression.path);
    if (OWNER_ROOTS.has(names[0] ?? '')) {
      continue;
    }
    const past = names.slice(names[0] === 'steps' ? 2 : 1);
    const field =
      past.find((name) => DELIVERY_CONTENT_FIELDS.has(name)) ??
      expression.filters.find((filter) => CONTENT_FILTERS.has(filter.name))?.name;
    if (field !== undefined) {
      reads.push({ path: names.join('.'), field });
    }
  }
  return reads;
}

/**
 * What a step that sends something out says when it reads content without opting in (plan 37, D-03,
 * S-24): `workflow.error.contentWithoutOptIn`, at each of its [fields] that reads some — none when the
 * step says `includeContent: true`. Pure: the `email.send` of F1 and the `webhook.call` of F2 both
 * call it.
 */
export function contentWithoutOptIn(
  step: WorkflowStep,
  fields: readonly string[],
): readonly WorkflowIssue[] {
  if (step.fields['includeContent'] === true) {
    return [];
  }
  return fields.flatMap((name) => {
    const value = step.fields[name];
    return typeof value !== 'string'
      ? []
      : contentRead(value).map((read) => ({
          path: [...step.path, name],
          messageKey: 'workflow.error.contentWithoutOptIn',
          params: { path: read.path, field: read.field },
        }));
  });
}
