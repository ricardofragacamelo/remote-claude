import type { ActionShape, FieldShape, FieldType } from '@application/workflow';
import { derefOf } from './workflow-schema-refs';

type Node = Readonly<Record<string, unknown>>;

/** The definitions a field names, and the control each one is drawn with (plan 36, B-07). */
const REFERENCED: Readonly<Record<string, FieldType>> = {
  template: 'template',
  engine: 'engine',
  permissions: 'permissions',
  duration: 'duration',
  condition: 'condition',
  name: 'text',
  steps: 'steps',
  next: 'next',
  responder: 'object',
  path: 'path',
};

/** A `type` of the schema, as the control of a field. */
const TYPED: Readonly<Record<string, FieldType>> = {
  string: 'text',
  integer: 'number',
  number: 'number',
  boolean: 'boolean',
  array: 'list',
  object: 'object',
};

/** The fields whose shape is a choice of several, by what they are (`output`, `onError`, `items`). */
const CHOICES: Readonly<Record<string, FieldType>> = {
  output: 'output',
  onError: 'fallback',
  onExhausted: 'fallback',
  items: 'items',
};

const deref = derefOf;

function typeOf(name: string, property: Node): FieldType {
  if (typeof property['x-control'] === 'string') {
    return property['x-control'] as FieldType;
  }
  if (typeof property['$ref'] === 'string') {
    return REFERENCED[String(property['$ref']).replace('#/$defs/', '')] ?? 'text';
  }
  if (Array.isArray(property['enum'])) {
    return 'enum';
  }
  if (Array.isArray(property['oneOf'])) {
    return CHOICES[name] ?? 'text';
  }
  return TYPED[String(property['type'])] ?? 'text';
}

function ceilingOf(property: Node): number | null {
  const ceiling = property['maximum'] ?? property['maxItems'];
  return typeof ceiling === 'number' ? ceiling : null;
}

function fieldsOf(properties: Node, required: readonly string[]): FieldShape[] {
  return Object.entries(properties)
    .filter(([name]) => name !== 'action')
    .map(([name, value]) => {
      const property = value as Node;
      return {
        name,
        type: typeOf(name, property),
        required: required.includes(name),
        options: Array.isArray(property['enum']) ? property['enum'].map(String) : [],
        max: ceilingOf(property),
      };
    });
}

/**
 * Every action of the format, as the editor's catalogue reads it (plan 36, B-07; D-06): its name, the
 * plan that brings it, whether it holds `steps`, and its fields — its own, then the ones every step
 * takes (`next`, `timeout`, `maxVisits`, `onError`, `onExhausted`, `notes`, `remediations`) — with
 * the control each is drawn with. An action added to the schema shows up here with no change (S-28).
 */
export function actionShapesOf(schema: Node): ActionShape[] {
  const common = deref(schema, '#/$defs/stepCommon');
  const commonFields = fieldsOf(common['properties'] as Node, []);
  return ((deref(schema, '#/$defs/step')['oneOf'] as Node[]) ?? []).map((branch) => {
    const action = deref(schema, branch['$ref']);
    const properties = action['properties'] as Node;
    const required = (action['required'] as string[] | undefined) ?? [];
    return {
      action: String((properties['action'] as Node)['const']),
      plan: typeof action['x-plan'] === 'number' ? action['x-plan'] : null,
      container: properties['steps'] !== undefined,
      fields: [...fieldsOf(properties, required), ...commonFields],
    };
  });
}

/** What the top of a text has that is no field of a form: the format, the steps, the drawing. */
const NOT_FORM_FIELDS = new Set(['format', 'steps', 'layout']);

/**
 * The fields of the top of a text — name, description, trigger, inputs, limits… —, as the mode
 * Configuration of the editor draws them (plan 40, B-14; D-11), with the same controls a step's
 * fields have. A field added to the top of the schema shows up here with no change.
 */
export function topFieldsOf(schema: Node): FieldShape[] {
  const properties = schema['properties'] as Node;
  const required = (schema['required'] as string[] | undefined) ?? [];
  return fieldsOf(properties, required).filter((field) => !NOT_FORM_FIELDS.has(field.name));
}
