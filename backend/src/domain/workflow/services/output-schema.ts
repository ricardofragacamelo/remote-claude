/**
 * The short dialect of structured output (proposal §6.8; plan 32, B-25): what a `session.start`
 * writes under `output.schema`, turned into the JSON Schema the engine answers against, and the
 * check the engine's answer passes again on this side.
 */

type Node = Readonly<Record<string, unknown>>;

/** The types of the dialect. */
export const OUTPUT_TYPES = ['text', 'number', 'boolean', 'enum', 'list', 'object'] as const;

export type OutputType = (typeof OUTPUT_TYPES)[number];

const SCALARS: Readonly<Record<string, string>> = {
  text: 'string',
  number: 'number',
  boolean: 'boolean',
};

function asNode(value: unknown): Node {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Node)
    : {};
}

/** The type a field says, or the one its other keys imply: `enum`, `fields`, `of`, else `text`. */
export function typeOf(field: Node): OutputType {
  const said = field['type'];
  if (typeof said === 'string' && (OUTPUT_TYPES as readonly string[]).includes(said)) {
    return said as OutputType;
  }
  if (Array.isArray(field['enum'])) {
    return 'enum';
  }
  if (field['fields'] !== undefined) {
    return 'object';
  }
  return field['of'] === undefined ? 'text' : 'list';
}

/** `of` written as a name is the field of that type. */
function itemOf(field: Node): Node {
  const of = field['of'];
  return typeof of === 'string' ? { type: of } : asNode(of);
}

function described(field: Node, schema: Node): Node {
  const description = field['description'];
  return typeof description === 'string' ? { ...schema, description } : schema;
}

function fieldSchema(field: Node): Node {
  const type = typeOf(field);
  switch (type) {
    case 'enum':
      return described(field, { type: 'string', enum: [...(field['enum'] as string[])] });
    case 'list':
      return described(field, { type: 'array', items: fieldSchema(itemOf(field)) });
    case 'object':
      return described(field, objectSchema(asNode(field['fields'])));
    default:
      return described(field, { type: SCALARS[type] });
  }
}

/** The fields of an object, every one required unless it says `optional`. */
function objectSchema(fields: Node): Node {
  const properties: Record<string, Node> = {};
  const required: string[] = [];
  for (const [name, field] of Object.entries(fields)) {
    properties[name] = fieldSchema(asNode(field));
    if (asNode(field)['optional'] !== true) {
      required.push(name);
    }
  }
  return { type: 'object', properties, required, additionalProperties: false };
}

/** [dialect] — the `output.schema` of a step — as the JSON Schema the engine answers against (S-123). */
export function jsonSchemaOf(dialect: Readonly<Record<string, unknown>>): Node {
  return objectSchema(dialect);
}

/** Where an output broke its schema: the path of the field, and what it should have been. */
export interface OutputMismatch {
  readonly field: string;
  readonly expected: string;
}

function pathOf(parent: string, name: string | number): string {
  if (typeof name === 'number') {
    return `${parent}[${String(name)}]`;
  }
  return parent === '' ? name : `${parent}.${name}`;
}

/** Whether [value] is a [type] of the scalars: a finite number, a boolean — any other a text. */
export function scalarHolds(type: string, value: unknown): boolean {
  switch (type) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    default:
      return typeof value === 'string';
  }
}

function checkList(field: Node, value: unknown, at: string): OutputMismatch | null {
  if (!Array.isArray(value)) {
    return { field: at, expected: 'list' };
  }
  const item = itemOf(field);
  for (const [index, entry] of value.entries()) {
    const broken = checkField(item, entry, pathOf(at, index));
    if (broken !== null) {
      return broken;
    }
  }
  return null;
}

function checkField(field: Node, value: unknown, at: string): OutputMismatch | null {
  const type = typeOf(field);
  switch (type) {
    case 'enum':
      return typeof value === 'string' && (field['enum'] as unknown[]).includes(value)
        ? null
        : { field: at, expected: 'enum' };
    case 'list':
      return checkList(field, value, at);
    case 'object':
      return checkObject(asNode(field['fields']), value, at);
    default:
      return scalarHolds(type, value) ? null : { field: at, expected: type };
  }
}

function checkObject(fields: Node, value: unknown, at: string): OutputMismatch | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { field: at === '' ? '$' : at, expected: 'object' };
  }
  const given = value as Node;
  for (const [name, field] of Object.entries(fields)) {
    const broken = checkEntry(asNode(field), given, name, at);
    if (broken !== null) {
      return broken;
    }
  }
  const extra = Object.keys(given).find((name) => !(name in fields));
  return extra === undefined ? null : { field: pathOf(at, extra), expected: 'absent' };
}

function checkEntry(field: Node, given: Node, name: string, at: string): OutputMismatch | null {
  if (!(name in given)) {
    return field['optional'] === true ? null : { field: pathOf(at, name), expected: 'present' };
  }
  return checkField(field, given[name], pathOf(at, name));
}

/**
 * Whether [output] holds against [dialect] (S-125) — checked again on this side, whatever the
 * engine promised: the first field that broke it, or `null`.
 */
export function outputMismatch(
  dialect: Readonly<Record<string, unknown>>,
  output: unknown,
): OutputMismatch | null {
  return checkObject(dialect, output, '');
}
