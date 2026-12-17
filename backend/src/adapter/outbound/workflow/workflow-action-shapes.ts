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

/**
 * The fields drawn by what they mean rather than by their type: the model and the effort of an agent
 * (chosen among what its engine accepts), a schedule and its time zone.
 */
const MEANINGS: Readonly<Record<string, FieldType>> = {
  model: 'model',
  effort: 'effort',
  cron: 'cron',
  timezone: 'timezone',
};

/** The texts a person writes at length — a prompt, a note, a body —, drawn in a box that grows. */
const LONG_TEXTS: ReadonlySet<string> = new Set([
  'prompt',
  'notes',
  'context',
  'body',
  'message',
  'text',
  'reason',
]);

/** A line of text or a template, as a box that grows when it is one of {@link LONG_TEXTS}. */
function lengthened(name: string, type: FieldType): FieldType {
  if (!LONG_TEXTS.has(name)) return type;
  if (type === 'template') return 'longTemplate';
  return type === 'text' ? 'longText' : type;
}

const deref = derefOf;

function typeOf(name: string, property: Node): FieldType {
  if (typeof property['x-control'] === 'string') {
    return property['x-control'] as FieldType;
  }
  const meaning = MEANINGS[name];
  if (meaning !== undefined && property['type'] === 'string') {
    return meaning;
  }
  return lengthened(name, declaredOf(name, property));
}

function declaredOf(name: string, property: Node): FieldType {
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

/** How deep the form follows an object into its fields — past it, a field is edited as text. */
const MAX_DEPTH = 3;

/** The object a property is, resolved: itself, the one its `$ref` names, or the object of a `oneOf`. */
function objectOf(schema: Node, property: Node): Node | null {
  const node = typeof property['$ref'] === 'string' ? deref(schema, property['$ref']) : property;
  if (node === undefined) {
    return null;
  }
  if (node['properties'] !== undefined || node['additionalProperties'] !== undefined) {
    return node;
  }
  // One object among the choices — a profile, or the profile with the lines it writes over — is that
  // object; several are a union the form cannot pick a branch of, and stay text.
  const objects = ((node['oneOf'] as Node[] | undefined) ?? [])
    .map((branch) => objectOf(schema, branch))
    .filter((each): each is Node => each !== null);
  return objects.length === 1 ? (objects[0] ?? null) : null;
}

/**
 * The values a property takes from a fixed set: its own `enum`, the one its `$ref` names, or those of
 * the choices of a `oneOf` that are one (`stop` beside `{ goto }`, for a fallback).
 */
function optionsOf(schema: Node, property: Node): string[] {
  const node = typeof property['$ref'] === 'string' ? deref(schema, property['$ref']) : property;
  if (node === undefined) {
    return [];
  }
  if (Array.isArray(node['enum'])) {
    return node['enum'].map(String);
  }
  if (typeof node['const'] === 'string') {
    return [node['const']];
  }
  const branches = (node['oneOf'] as Node[] | undefined) ?? [];
  return [...new Set(branches.flatMap((branch) => optionsOf(schema, branch)))];
}

/** The type a property is drawn as: an object with known fields is a group of controls. */
function drawnAs(
  declared: FieldType,
  object: Node | null,
  isMap: boolean,
  options: readonly string[],
): FieldType {
  if (isMap && (declared === 'object' || declared === 'text')) {
    return 'map';
  }
  if (declared !== 'text') {
    return declared;
  }
  if (object?.['properties'] !== undefined) {
    return 'object';
  }
  return options.length > 0 ? 'enum' : declared;
}

/**
 * Whether every choice of a `oneOf` is a value (`const`, `enum`) — a text that may also be an object
 * or anything else is not one of a fixed set, and keeps no options.
 */
function onlyValues(property: Node): boolean {
  const branches = property['oneOf'];
  return (
    !Array.isArray(branches) ||
    (branches as Node[]).every((branch) => 'const' in branch || Array.isArray(branch['enum']))
  );
}

/**
 * The variants of a union — one of several objects told apart by `discriminator` —, each the values
 * of the discriminator that choose it and its other fields.
 */
function variantsOf(schema: Node, node: Node, discriminator: string, depth: number): FieldShape[] {
  return ((node['oneOf'] as Node[] | undefined) ?? []).map((branch, index) => {
    const object = objectOf(schema, branch) ?? {};
    const properties = { ...((object['properties'] as Node | undefined) ?? {}) };
    const chooser = (properties[discriminator] as Node | undefined) ?? {};
    delete properties[discriminator];
    return {
      name: `variant${String(index)}`,
      type: 'object',
      required: false,
      options: optionsOf(schema, chooser),
      max: null,
      children: fieldsOf(
        schema,
        properties,
        (object['required'] as string[] | undefined) ?? [],
        depth + 1,
      ),
      item: null,
      entry: null,
      discriminator: null,
    };
  });
}

/** The field a union is told apart by, when the property is one. */
function discriminatorOf(schema: Node, property: Node): { node: Node; name: string } | null {
  const node = typeof property['$ref'] === 'string' ? deref(schema, property['$ref']) : property;
  const name = (node?.['discriminator'] as Node | undefined)?.['propertyName'];
  return node !== undefined && typeof name === 'string' && Array.isArray(node['oneOf'])
    ? { node, name }
    : null;
}

/** A union: the field it is told apart by, and one child for each of its variants. */
function unionShapeOf(
  schema: Node,
  name: string,
  union: { node: Node; name: string },
  required: boolean,
  depth: number,
): FieldShape {
  return {
    name,
    type: 'union',
    required,
    options: [],
    max: null,
    children: variantsOf(schema, union.node, union.name, depth),
    item: null,
    entry: null,
    discriminator: union.name,
  };
}

/** What each value of a map is — when [object] is one: no fields of its own, a schema for any. */
function mapEntryOf(object: Node | null): Node | null {
  const entry = object?.['additionalProperties'];
  const isMap = object?.['properties'] === undefined && typeof entry === 'object' && entry !== null;
  return isMap ? (entry as Node) : null;
}

/** What each element of a list is — when the property is one, and the form still follows it. */
function listItemOf(declared: FieldType, property: Node, depth: number): Node | null {
  const items = property['items'];
  return declared === 'list' && typeof items === 'object' && items !== null && depth < MAX_DEPTH
    ? (items as Node)
    : null;
}

/** The fields of an object drawn as a group — none for anything else. */
function childrenOf(schema: Node, object: Node | null, type: FieldType, depth: number) {
  if (object === null || !['object', 'permissions', 'output', 'fallback'].includes(type)) {
    return [];
  }
  return fieldsOf(
    schema,
    (object['properties'] as Node | undefined) ?? {},
    (object['required'] as string[] | undefined) ?? [],
    depth + 1,
  );
}

/** A property as the form draws it, with what it holds — its fields, its element, its entry. */
function shapeOf(
  schema: Node,
  name: string,
  property: Node,
  required: boolean,
  depth: number,
): FieldShape {
  const union = depth < MAX_DEPTH ? discriminatorOf(schema, property) : null;
  if (union !== null) {
    return unionShapeOf(schema, name, union, required, depth);
  }
  const declared = typeOf(name, property);
  const object = depth < MAX_DEPTH ? objectOf(schema, property) : null;
  const found = mapEntryOf(object);
  const item = listItemOf(declared, property, depth);
  const options = declared !== 'text' || onlyValues(property) ? optionsOf(schema, property) : [];
  const type = drawnAs(declared, object, found !== null, options);
  const entry = type === 'map' ? found : null;
  return {
    name,
    type,
    required,
    options,
    max: ceilingOf(property),
    children: childrenOf(schema, entry === null ? object : null, type, depth),
    item: item === null ? null : shapeOf(schema, name, item, false, depth + 1),
    entry: entry === null ? null : shapeOf(schema, name, entry, false, depth + 1),
    discriminator: null,
  };
}

function fieldsOf(
  schema: Node,
  properties: Node,
  required: readonly string[],
  depth = 0,
): FieldShape[] {
  return Object.entries(properties)
    .filter(([name]) => name !== 'action')
    .map(([name, value]) => shapeOf(schema, name, value as Node, required.includes(name), depth));
}

/**
 * Every action of the format, as the editor's catalogue reads it (plan 36, B-07; D-06): its name, the
 * plan that brings it, whether it holds `steps`, and its fields — its own, then the ones every step
 * takes (`next`, `timeout`, `maxVisits`, `onError`, `onExhausted`, `notes`, `remediations`) — with
 * the control each is drawn with. An action added to the schema shows up here with no change (S-28).
 */
export function actionShapesOf(schema: Node): ActionShape[] {
  const common = deref(schema, '#/$defs/stepCommon');
  const commonFields = fieldsOf(schema, common['properties'] as Node, []);
  return ((deref(schema, '#/$defs/step')['oneOf'] as Node[]) ?? []).map((branch) => {
    const action = deref(schema, branch['$ref']);
    const properties = action['properties'] as Node;
    const required = (action['required'] as string[] | undefined) ?? [];
    return {
      action: String((properties['action'] as Node)['const']),
      plan: typeof action['x-plan'] === 'number' ? action['x-plan'] : null,
      container: properties['steps'] !== undefined,
      fields: [...fieldsOf(schema, properties, required), ...commonFields],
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
  return fieldsOf(schema, properties, required).filter((field) => !NOT_FORM_FIELDS.has(field.name));
}
