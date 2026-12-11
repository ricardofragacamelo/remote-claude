import { dependenciesOf, parseExpression, valuesAt } from '@domain/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  NewItem,
} from '../ports/workflow-action.port';
import { maxIterationsOf, onItemFailureOf } from '../run-loop-flow';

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

/**
 * `foreach` (plan 34, B-06): the batches from the list of the YAML, of the inputs or of a step's
 * output — one session per batch, in order (D-04, proposal D-10). A list from the YAML or the inputs
 * is a person's; from a step, the agent's (D-07). Something that is not a list, or longer than the
 * ceiling of the installation, fails the step with the path it came from (S-26).
 */
export class ForeachAction implements ActionHandler {
  readonly action = 'foreach';

  constructor(private readonly maxItems: number) {}

  start(context: ActionContext): Promise<ActionOutcome> {
    const items = context.step.fields['items'];
    const read: ReturnType<typeof listOf> = Array.isArray(items)
      ? { values: items, person: true }
      : listOf(String(items), context.scope);
    if ('path' in read) {
      return Promise.resolve(this.invalid(read.path, 'list'));
    }
    if (read.values.length > this.maxItems) {
      return Promise.resolve(this.invalid('items', `atMost${String(this.maxItems)}`));
    }
    // A list from the inputs or a planner: its `dependsOn` checked when the run reads it (S-156).
    const graph = dependenciesOf(read.values);
    if ('messageKey' in graph) {
      return Promise.resolve(this.invalid('items', graph.messageKey));
    }
    const origin = read.person ? 'user' : 'agent';
    const batches: NewItem[] = read.values.map((value) => ({
      label: labelOf(value),
      labelOrigin: origin,
      value,
    }));
    return Promise.resolve({
      kind: 'enter',
      loop: { kind: 'foreach', items: batches, onItemFailure: onItemFailureOf(context.step) },
    });
  }

  private invalid(field: string, expected: string): ActionOutcome {
    return { kind: 'failed', error: { kind: 'invalidOutput', params: { field, expected } } };
  }
}

/**
 * `repeat` (plan 34, B-07): its steps once per iteration, until `until` holds after one — at most
 * `maxIterations` (10 when unsaid, 50 at most); past it, `limitExceeded`, and raising it goes on from
 * the next iteration (S-30).
 */
export class RepeatAction implements ActionHandler {
  readonly action = 'repeat';

  start(context: ActionContext): Promise<ActionOutcome> {
    const definition: WorkflowDefinition = context.definition;
    return Promise.resolve({
      kind: 'enter',
      loop: {
        kind: 'repeat',
        maxIterations: maxIterationsOf(context.run, context.step, definition),
      },
    });
  }
}
