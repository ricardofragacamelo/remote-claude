import { isRecord } from '@domain/shared';
import type {
  WorkflowDefinition,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';
import { FlowGraph } from './flow-graph';
import { typeOf } from './output-schema';
import { loopsAround, stepOf } from './step-index';

/** The groups a value a step may read falls in (plan 42, D-03, D-17). */
export type ScopeGroup = 'inputs' | 'steps' | 'maybe' | 'batch' | 'run' | 'trigger';

/** One value a step may read: what to write between `{{ }}`, and what explains it. */
export interface ScopeItem {
  readonly expression: string;
  readonly group: ScopeGroup;
  readonly type: string;
  /** What the text says of it — the label of an input, the description of an output field. */
  readonly description: string | null;
  /** What the product says of it, when the text says nothing. */
  readonly messageKey: string | null;
  /** An example of the value, as JSON text. */
  readonly example: string | null;
  /** The step it comes from, for `steps` and `maybe`. */
  readonly step: string | null;
}

/**
 * The outputs an action writes whatever its schema (plan 42, D-03): what the engine always puts in
 * `output` of a step of that action — the session and its last answer, the answer of a webhook.
 */
const ACTION_OUTPUTS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  'session.start': [
    ['sessionId', 'text'],
    ['text', 'text'],
  ],
  'session.prompt': [
    ['sessionId', 'text'],
    ['text', 'text'],
  ],
  'webhook.call': [
    ['status', 'number'],
    ['ok', 'boolean'],
    ['body', 'object'],
  ],
};

/** What a trigger brings to `trigger.*`, by its `on` (plan 42, D-17) — the fields the engine fills. */
const SESSION_FIELDS: readonly (readonly [string, string])[] = [
  ['session.id', 'text'],
  ['session.title', 'text'],
  ['session.workspace', 'text'],
];

const TRIGGER_FIELDS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  'session.started': SESSION_FIELDS,
  'session.turnCompleted': [...SESSION_FIELDS, ['turn', 'number'], ['lastMessage', 'text']],
  'session.closed': [...SESSION_FIELDS, ['reason', 'text']],
  'session.questionAsked': [...SESSION_FIELDS, ['requestId', 'text'], ['questions', 'list']],
  'session.planProposed': [...SESSION_FIELDS, ['requestId', 'text'], ['plan', 'text']],
  'permission.requested': SESSION_FIELDS,
  'tool.completed': [...SESSION_FIELDS, ['kind', 'text'], ['status', 'text']],
  'files.changed': [
    ['workspace', 'text'],
    ['changes', 'list'],
    ['truncated', 'boolean'],
  ],
  schedule: [['firedAt', 'text']],
};

/** What a run brings to every step (the engine's `scopeOf`). */
const RUN_FIELDS: readonly (readonly [string, string])[] = [
  ['run.id', 'text'],
  ['run.depth', 'number'],
  ['workflow.name', 'text'],
  ['workflow.version', 'number'],
  ['now', 'text'],
];

/**
 * The key the product explains a value of its own with — [path] in camel case, three segments at
 * most (`trigger.session.id` → `workflow.scope.triggerSessionId`).
 */
function keyOf(path: string): string {
  const [first, ...rest] = path.split('.');
  return `workflow.scope.${first ?? ''}${rest.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('')}`;
}

function exampleText(value: unknown): string | null {
  return value === undefined || value === null ? null : JSON.stringify(value);
}

function product(
  group: ScopeGroup,
  expression: string,
  type: string,
  messageKey: string,
): ScopeItem {
  return { expression, group, type, description: null, messageKey, example: null, step: null };
}

/** Every step that has to run for [target] to be reached in [graph]: its dominators. */
function dominators(
  steps: ReadonlyMap<string, WorkflowStep>,
  target: string,
  before: ReadonlySet<string>,
): ReadonlySet<string> {
  const [entry] = steps.keys();
  const found = new Set<string>();
  for (const candidate of before) {
    if (candidate === entry || !reaches(steps, entry as string, target, candidate)) {
      found.add(candidate);
    }
  }
  return found;
}

/** Whether [target] is reached from [start] without going through [avoid]. */
function reaches(
  steps: ReadonlyMap<string, WorkflowStep>,
  start: string,
  target: string,
  avoid: string,
): boolean {
  // [start] is the entry, which [dominators] never asks to avoid.
  const without = new Map([...steps].filter(([name]) => name !== avoid));
  return start === target || new FlowGraph(without).before(target).has(start);
}

/** The items of one step that runs before: its state, its own outputs and its schema's. */
function stepItems(step: WorkflowStep, group: 'steps' | 'maybe'): ScopeItem[] {
  const items: ScopeItem[] = [
    {
      ...product(group, `steps.${step.name}.status`, 'text', keyOf('step.status')),
      step: step.name,
    },
  ];
  for (const [field, type] of ACTION_OUTPUTS[step.action] ?? []) {
    items.push({
      ...product(group, `steps.${step.name}.output.${field}`, type, keyOf(`output.${field}`)),
      step: step.name,
    });
  }
  const output = step.fields['output'];
  const schema = isRecord(output) ? output['schema'] : undefined;
  for (const [field, spec] of Object.entries(isRecord(schema) ? schema : {})) {
    if (!isRecord(spec)) {
      continue;
    }
    items.push({
      expression: `steps.${step.name}.output.${field}`,
      group,
      type: typeOf(spec),
      description: typeof spec['description'] === 'string' ? spec['description'] : null,
      messageKey: null,
      example: exampleText(spec['example']),
      step: step.name,
    });
  }
  return items;
}

/** The steps of one list that run before [target] in it: always, and only on some ways. */
function before(
  steps: ReadonlyMap<string, WorkflowStep>,
  target: string,
): { readonly always: WorkflowStep[]; readonly maybe: WorkflowStep[] } {
  const all = new FlowGraph(steps).before(target);
  // A loop back to the step puts it among its own: it reads what an earlier visit wrote, maybe.
  const reached = new Set([...all].filter((name) => name !== target));
  const sure = dominators(steps, target, reached);
  const pick = (names: Iterable<string>): WorkflowStep[] =>
    [...steps.values()].filter((step) => new Set(names).has(step.name));
  return { always: pick(sure), maybe: pick([...reached].filter((name) => !sure.has(name))) };
}

function batchItems(loop: WorkflowStep): ScopeItem[] {
  if (loop.action === 'repeat') {
    return [product('batch', 'iteration', 'number', keyOf('iteration'))];
  }
  const items = ['value', 'index', 'number', 'label'].map((field) =>
    product(
      'batch',
      `item.${field}`,
      field === 'index' || field === 'number' ? 'number' : 'text',
      keyOf(`item.${field}`),
    ),
  );
  const alias = loop.fields['as'];
  if (typeof alias === 'string') {
    items.push(product('batch', alias, 'any', keyOf('item.alias')));
  }
  return items;
}

function inputItems(definition: WorkflowDefinition): ScopeItem[] {
  return definition.inputs.map((input) => ({
    expression: `inputs.${input.name}`,
    group: 'inputs',
    type: input.type,
    description: input.label === '' ? null : input.label,
    messageKey: null,
    example: exampleText(input.example ?? input.defaultValue),
    step: null,
  }));
}

/**
 * The steps that run before [step] in each list it is in — its own, then each around it, the top
 * last: before it in its own list, and before the loop that holds it in the list around.
 */
function levels(
  definition: WorkflowDefinition,
  step: string,
): { readonly always: WorkflowStep[]; readonly maybe: WorkflowStep[] }[] {
  const loops = loopsAround(definition, step);
  const lists = [...loops.map((loop) => loop.children), definition.steps];
  return lists.map((list, index) =>
    before(
      list as ReadonlyMap<string, WorkflowStep>,
      index === 0 ? step : (loops[index - 1] as WorkflowStep).name,
    ),
  );
}

/** Every step that may run before [step], at any level (plan 42, D-02): what a test from it presumes ran. */
export function stepsBefore(definition: WorkflowDefinition, step: string): readonly WorkflowStep[] {
  return levels(definition, step).flatMap((found) => [...found.always, ...found.maybe]);
}

/**
 * What [step] may read in a template (plan 42, B-04, D-03): the inputs; the outputs of the steps that
 * **always** run before it — its dominators, in its own list and in each list around it — and, apart,
 * the ones that only run on some ways (`maybe`); the batch of each loop around it; what the run and
 * the trigger bring. `null` is outside every step: only the inputs (S-68). `undefined` when the
 * definition has no such step.
 */
export function dataScope(
  definition: WorkflowDefinition,
  step: string | null,
): readonly ScopeItem[] | undefined {
  const inputs = inputItems(definition);
  if (step === null) {
    return inputs;
  }
  const own = stepOf(definition, step);
  if (own === undefined) {
    return undefined;
  }
  const always: ScopeItem[] = [];
  const maybe: ScopeItem[] = [];
  for (const found of levels(definition, step)) {
    always.unshift(...found.always.flatMap((each) => stepItems(each, 'steps')));
    maybe.unshift(...found.maybe.flatMap((each) => stepItems(each, 'maybe')));
  }
  const loops = loopsAround(definition, step);
  return [
    ...inputs,
    ...always,
    ...maybe,
    ...loops.flatMap(batchItems),
    ...RUN_FIELDS.map(([path, type]) => product('run', path, type, keyOf(path))),
    product('trigger', 'trigger.on', 'text', keyOf('trigger.on')),
    ...(TRIGGER_FIELDS[definition.trigger.on] ?? []).map(([path, type]) =>
      product('trigger', `trigger.${path}`, type, keyOf(`trigger.${path}`)),
    ),
  ];
}
