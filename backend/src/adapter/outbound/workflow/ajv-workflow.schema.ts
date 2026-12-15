import { createRequire } from 'node:module';

import Ajv2020 from 'ajv/dist/2020';
import type { ErrorObject, ValidateFunction } from 'ajv';

import type { ActionShape, FieldShape, WorkflowSchema } from '@application/workflow';
import type { IssuePath, WorkflowCatalogue, WorkflowIssue } from '@domain/workflow';
import { actionShapesOf, topFieldsOf } from './workflow-action-shapes';
import { derefOf } from './workflow-schema-refs';

type Node = Readonly<Record<string, unknown>>;

/** The format a person writes, as the contract publishes it (plan 32, D-02, D-35). */
const WORKFLOW_SCHEMA = createRequire(import.meta.url)(
  '@remote-claude/contracts/formats/workflow.schema.json',
) as Node;

/** The keys of the vendor: metadata to a validator. */
const VENDOR_KEYWORDS = ['x-generate', 'x-plan', 'x-control'];

const deref = derefOf;

function planOf(node: Node): number | null {
  return typeof node['x-plan'] === 'number' ? node['x-plan'] : null;
}

/** What the schema knows (D-07): every action and trigger, and the fields of a later plan. */
export function catalogueOf(schema: Node): WorkflowCatalogue {
  const actions = new Map<string, number | null>();
  for (const branch of (deref(schema, '#/$defs/step')['oneOf'] as Node[]) ?? []) {
    const action = deref(schema, branch['$ref']);
    const name = ((action['properties'] as Node)['action'] as Node)['const'];
    actions.set(String(name), planOf(action));
  }

  const triggers = new Map<string, number | null>();
  for (const branch of (deref(schema, '#/$defs/trigger')['oneOf'] as Node[]) ?? []) {
    const trigger = deref(schema, branch['$ref']);
    const on = (trigger['properties'] as Node)['on'] as Node;
    const names = on['const'] === undefined ? (on['enum'] as string[]) : [String(on['const'])];
    for (const name of names) {
      triggers.set(name, planOf(trigger));
    }
  }

  const fields = new Map<string, number>();
  const collect = (properties: Node, prefix: string): void => {
    for (const [name, property] of Object.entries(properties)) {
      const plan = planOf(property as Node);
      if (plan !== null) {
        fields.set(`${prefix}${name}`, plan);
      }
    }
  };
  collect(schema['properties'] as Node, '');
  collect(deref(schema, '#/$defs/limits')['properties'] as Node, 'limits.');
  const output = (deref(schema, '#/$defs/sessionStart')['properties'] as Node)['output'] as Node;
  for (const option of output['oneOf'] as Node[]) {
    const plan = planOf(option);
    if (option['const'] === 'handoff' && plan !== null) {
      fields.set('output:handoff', plan);
    }
  }

  return { actions, triggers, fields };
}

function pointer(instancePath: string): IssuePath {
  return instancePath
    .split('/')
    .slice(1)
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'))
    .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

/** How one keyword of the validator is told: the key of ours, where, and the parameters. */
type Telling = (error: ErrorObject, at: IssuePath, params: Node) => WorkflowIssue;

const at =
  (
    messageKey: string,
    read: (params: Node, error: ErrorObject, path: IssuePath) => Node,
  ): Telling =>
  (error, path, params) => ({ path, messageKey, params: read(params, error, path) });

const limit = (messageKey: string): Telling =>
  at(messageKey, (params) => ({ limit: params['limit'] }));

const unknownField: Telling = (_, path, params) => {
  const field = params['additionalProperty'] ?? params['unevaluatedProperty'];
  return {
    path: [...path, String(field)],
    messageKey: 'workflow.error.unknownField',
    params: { field },
  };
};

const invalidValue = at('workflow.error.invalidValue', (params, error, path) => {
  const allowed = (params['allowedValues'] ?? [params['allowedValue']]) as unknown[];
  // `plan` is a mode of one engine; the canonical one is `read-only` (D-08).
  const suggestion = error.data === 'plan' && path.at(-1) === 'permissions' ? 'read-only' : null;
  return { allowed: allowed.map(String).join(', '), suggestion };
});

/** Each keyword of the validator, as a key of ours (B-06); any other is a shape the field does not take. */
const TELLINGS: Readonly<Record<string, Telling>> = {
  required: at('workflow.error.missingField', (params) => ({ field: params['missingProperty'] })),
  additionalProperties: unknownField,
  unevaluatedProperties: unknownField,
  enum: invalidValue,
  const: invalidValue,
  type: at('workflow.error.invalidType', (params) => ({ expected: params['type'] })),
  propertyNames: (_, path, params) => ({
    path: [...path, String(params['propertyName'])],
    messageKey: 'workflow.error.invalidName',
    params: { name: params['propertyName'] },
  }),
  minimum: limit('workflow.error.outOfRange'),
  maximum: limit('workflow.error.outOfRange'),
  exclusiveMinimum: limit('workflow.error.outOfRange'),
  maxItems: limit('workflow.error.tooMany'),
  maxProperties: limit('workflow.error.tooMany'),
  minItems: limit('workflow.error.tooFew'),
  minProperties: limit('workflow.error.tooFew'),
  pattern: at('workflow.error.invalidText', () => ({})),
  minLength: limit('workflow.error.invalidText'),
  maxLength: limit('workflow.error.invalidText'),
};

const invalidShape: Telling = (_, path) => ({
  path,
  messageKey: 'workflow.error.invalidShape',
  params: {},
});

/** What one error of the validator says, as a key of ours (B-06). */
function issueOf(error: ErrorObject): WorkflowIssue {
  const telling = TELLINGS[error.keyword] ?? invalidShape;
  return telling(error, pointer(error.instancePath), error.params as Node);
}

/**
 * Only the errors worth telling: where a `oneOf` failed, its own error — the complaint of each
 * branch it tried would repeat it in words that name branches the person never wrote; and a
 * `propertyNames` reported once, by itself.
 */
function telling(errors: readonly ErrorObject[]): ErrorObject[] {
  const oneOf = errors
    .filter((error) => error.keyword === 'oneOf')
    .map((error) => error.instancePath);
  return errors.filter((error) => {
    if (error.keyword === 'oneOf' || error.keyword === 'propertyNames') {
      return true;
    }
    if (error.propertyName !== undefined) {
      return false;
    }
    return !oneOf.some(
      (path) => error.instancePath === path || error.instancePath.startsWith(`${path}/`),
    );
  });
}

/**
 * The format of a workflow checked with `ajv` against the JSON Schema of the contract (plan 32, D-35):
 * every problem at once, each at its place, as a key the client translates.
 */
export class AjvWorkflowSchema implements WorkflowSchema {
  private readonly validate: ValidateFunction;
  private readonly known: WorkflowCatalogue;
  private readonly shapes: readonly ActionShape[];
  private readonly top: readonly FieldShape[];

  constructor(private readonly schema: Node = WORKFLOW_SCHEMA) {
    const ajv = new Ajv2020({
      allErrors: true,
      discriminator: true,
      verbose: true,
      strict: true,
      strictRequired: false,
      strictTypes: false,
    });
    ajv.addVocabulary(VENDOR_KEYWORDS);
    this.validate = ajv.compile(schema);
    this.known = catalogueOf(schema);
    this.shapes = actionShapesOf(schema);
    this.top = topFieldsOf(schema);
  }

  actions(): readonly ActionShape[] {
    return this.shapes;
  }

  topFields(): readonly FieldShape[] {
    return this.top;
  }

  /** The schema itself — what the assistant's first turn carries (plan 38, D-10). */
  source(): Readonly<Record<string, unknown>> {
    return this.schema;
  }

  catalogue(): WorkflowCatalogue {
    return this.known;
  }

  check(value: unknown): readonly WorkflowIssue[] {
    if (this.validate(value)) {
      return [];
    }
    return telling(this.validate.errors as ErrorObject[]).map(issueOf);
  }
}
