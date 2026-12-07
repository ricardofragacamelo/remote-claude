/**
 * Reading `packages/contracts/schema/` into the model the TypeScript and Dart emitters share.
 *
 * The schemas are the source of truth for the WebSocket protocol, and this is the only place
 * that interprets them. It accepts a deliberately small subset of JSON Schema — object, string,
 * integer, boolean, array, enum, const — and **refuses** anything outside it rather than
 * emitting something that silently means less than the schema says.
 */

/** Keywords a message schema may carry beyond the subset below. */
const METADATA = new Set([
  '$schema',
  '$id',
  'title',
  'description',
  'x-kind',
  'x-type',
  'x-protocol-version',
  'x-route',
  'x-timeline',
]);

/**
 * The two classes an event can carry (plan 27, D-02): `conversation` changes the timeline — a
 * message, a tool, a turn, a compaction, an undo — `silent` is screen state (`workspace.*`,
 * `transcript.*`, `diag.*`, `session.mcpStatusChanged`…). Every event needs exactly one; nothing
 * else carries `x-timeline` at all.
 */
export const TIMELINE_CLASSES = ['conversation', 'silent'];

/**
 * The bounds the subset understands, and the one declared type each of them may bound.
 *
 * A limit on any other type would be read and then mean nothing — `maxLength` on an integer, say —
 * which is exactly what the generator refuses rather than emits.
 */
const LIMIT_KEYWORDS_OF_TYPE = new Map([
  ['maxItems', 'array'],
  ['minItems', 'array'],
  ['maxLength', 'string'],
  ['minimum', 'integer'],
]);

/** Keywords the subset understands. */
const SUPPORTED = new Set([
  'type',
  'properties',
  'required',
  'items',
  'enum',
  'const',
  'x-required-when',
  'x-nullable',
  ...LIMIT_KEYWORDS_OF_TYPE.keys(),
]);

/** The `kind` values the envelope allows; a message declaring anything else is rejected. */
export const FRAME_KINDS = ['command', 'event', 'request', 'response', 'ack', 'error'];

/**
 * Kinds that are **not** frames: a payload that travels over HTTP and is still one contract.
 *
 * Device registration is the case it exists for. The payload has to mean the same thing in three
 * languages, exactly like a frame does, but it never crosses a socket — so it gets its type and
 * its guard and no `frameType` entry, because a client offering to send `device.register` on the
 * WebSocket would be offering something the gateway has no handler for.
 */
export const PAYLOAD_KINDS = ['http'];

/** A schema the generator cannot honour. Thrown rather than worked around. */
export class ContractError extends Error {
  /**
   * @param {string} source file the problem is in
   * @param {string} message
   */
  constructor(source, message) {
    super(`${source}: ${message}`);
    this.name = 'ContractError';
    this.source = source;
  }
}

/**
 * @typedef {{ kind: 'string' | 'integer' | 'boolean' | 'record' }} PrimitiveType
 * @typedef {{ kind: 'const', value: unknown, of: 'string' | 'integer' | 'boolean' }} ConstType
 * @typedef {{ kind: 'enum', values: string[] }} EnumType
 * @typedef {{ kind: 'object', name: string }} ObjectType
 * @typedef {{ kind: 'array', items: TypeRef }} ArrayType
 * @typedef {PrimitiveType | ConstType | EnumType | ObjectType | ArrayType} TypeRef
 */

/**
 * @typedef {object} Field
 * @property {string} name
 * @property {boolean} required
 * @property {string} description
 * @property {TypeRef} type
 * @property {Limits} limits the bounds the schema gives the field; empty when it gives none
 * @property {boolean} nullable whether the field may be `null` — `x-nullable`, for an answer of
 *   HTTP that says "none" with `null` and that a published client already reads that way
 */

/**
 * The bounds of one field — how many items at most and at least, how many characters, the least
 * value.
 *
 * They live in the schema for the reason `x-required-when` does: a ceiling written by hand in each
 * end is a ceiling that holds in two of them. An absent bound is no bound.
 *
 * @typedef {{ readonly maxItems?: number, readonly minItems?: number, readonly maxLength?: number, readonly minimum?: number }} Limits
 */

/**
 * A field the contract requires only in a given case — `reason` when the decision is `deny`,
 * `seq` when the frame is an event.
 *
 * It lives in the schema rather than in each end's validation because a rule spread over three
 * languages is a rule that holds in two of them. See
 * docs/architecture/shared/05-websocket-protocol.md.
 *
 * @typedef {object} Conditional
 * @property {string} field the field that becomes required
 * @property {string} whenField the field that decides
 * @property {string | boolean | null} equals the value of `whenField` that makes `field`
 *   required, or `null` when it is the presence or absence of `whenField` that does
 * @property {'absent' | 'present' | null} presence set when the rule fires on `whenField` being
 *   missing — a field that existed before the one that now decides, and keeps its old meaning — or
 *   on it being there at all — a field that only makes sense beside another
 * @property {string} because why the rule exists, carried into the generated comment
 */

/**
 * @typedef {object} Interface
 * @property {string} name
 * @property {string} description
 * @property {Field[]} fields
 * @property {Conditional[]} conditionals
 */

/**
 * @typedef {object} Message
 * @property {string} name e.g. `ConnectionAuthenticate`
 * @property {string} frameKind one of FRAME_KINDS, or one of PAYLOAD_KINDS
 * @property {string} frameType e.g. `connection.authenticate`
 * @property {boolean} frame whether it travels as a frame; false for a PAYLOAD_KINDS message
 * @property {string} description
 * @property {string} payload name of the payload interface
 * @property {'conversation' | 'silent' | null} timeline one of TIMELINE_CLASSES for an event,
 *   `null` for every other `frameKind` — a command, a request, a response, an ack or an error never
 *   carries one (plan 27, D-02)
 */

/**
 * A message whose whole payload is a shared definition, named again rather than declared twice —
 * a route whose answer is exactly a shared shape (the one item of its own list, say) does not
 * also require a second, physically duplicated copy of that shape (plan 28, B-48).
 *
 * @typedef {object} Alias
 * @property {string} name the message's own payload name, e.g. `DevicePayload`
 * @property {string} of the definition it names again, e.g. `Device`
 * @property {string} description
 */

/**
 * @typedef {object} Model
 * @property {Interface} envelope
 * @property {number} protocolVersion the version this build speaks — `x-protocol-version` of the
 *   envelope; the server also accepts the one before it, for the window of plan 28, D-08
 * @property {Interface[]} interfaces every named object type, dependencies first
 * @property {Message[]} messages
 * @property {Alias[]} aliases
 */

/** @param {string} text @returns {string} */
function pascalCase(text) {
  return text
    .split(/[^A-Za-z0-9]+/)
    .filter((part) => part !== '')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/**
 * @param {string} source
 * @param {Record<string, unknown>} schema
 */
function rejectUnknownKeywords(source, schema) {
  for (const keyword of Object.keys(schema)) {
    if (!SUPPORTED.has(keyword) && !METADATA.has(keyword)) {
      throw new ContractError(source, `\`${keyword}\` is outside the supported JSON Schema subset`);
    }
  }
}

/**
 * Resolves one property schema to a type, collecting nested object types as named interfaces.
 *
 * @param {string} source
 * @param {string} name name to give a nested object
 * @param {Record<string, unknown>} schema
 * @param {Collector} collector
 * @returns {TypeRef}
 */
function resolveType(source, name, schema, collector) {
  if (schema['$ref'] !== undefined) {
    return resolveRef(source, name, schema, collector);
  }

  rejectUnknownKeywords(source, schema);

  const declared = schema['type'];
  if (typeof declared !== 'string') {
    throw new ContractError(source, `\`${name}\` declares no \`type\``);
  }

  if (schema['const'] !== undefined) {
    return { kind: 'const', value: schema['const'], of: constKind(declared) };
  }

  if (schema['enum'] !== undefined) {
    return resolveEnum(source, name, schema['enum']);
  }

  const resolve = RESOLVERS.get(declared);
  if (resolve === undefined) {
    throw new ContractError(source, `\`${name}\` has unsupported type \`${declared}\``);
  }
  return resolve(source, name, schema, collector);
}

/**
 * Where a `$ref` may point: a file of `definitions/`, from a message (`../definitions/…`) or from
 * another definition (`./…`, or the bare name) — or a format of `formats/` the generator reads, the
 * record of a run being the answer of a route (plan 32, D-35).
 */
const DEFINITION_REF = /^(?:\.\.\/(?:definitions|formats)\/|\.\/)?([a-z0-9-]+\.schema\.json)$/;

/**
 * A shape written once and used by several messages — the answers to a question travel in the
 * response, in the event that settles it and in the history (plan 24, D-28).
 *
 * Without it the same object is written three times, and a field added to one copy is the field a
 * client of another never learns about. Nothing but `description` and `x-nullable` may stand
 * beside the `$ref`: a sibling `type` or bound would be read here and silently mean something
 * else from the definition, but nullability is a fact about this *field*, not about the shape the
 * definition names — the one case the definition itself cannot say on the field's behalf.
 *
 * @param {string} source
 * @param {string} name
 * @param {Record<string, unknown>} schema
 * @param {Collector} collector
 * @returns {ObjectType}
 */
function resolveRef(source, name, schema, collector) {
  const beside = Object.keys(schema).find(
    (key) => key !== '$ref' && key !== 'description' && key !== 'x-nullable',
  );
  if (beside !== undefined) {
    throw new ContractError(
      source,
      `\`${name}\` has \`${beside}\` beside \`$ref\` — the definition says what it is`,
    );
  }

  return { kind: 'object', name: definitionNameFromRef(source, name, schema['$ref'], collector) };
}

/**
 * The interface a `$ref` names — collecting its definition, the first time anything refers to it.
 *
 * @param {string} source
 * @param {string} name
 * @param {unknown} ref
 * @param {Collector} collector
 * @returns {string} the name of the interface the ref resolves to
 */
function definitionNameFromRef(source, name, ref, collector) {
  const file = typeof ref === 'string' ? DEFINITION_REF.exec(ref)?.[1] : undefined;
  const definition = file === undefined ? undefined : collector.definitions.get(file);

  if (definition === undefined) {
    throw new ContractError(
      source,
      `\`${name}\` refers to ${JSON.stringify(ref)}, which is no file of \`definitions/\``,
    );
  }

  return define(definition, collector);
}

/**
 * Collects a definition as an interface named by its `title`, once however many fields refer to it.
 *
 * @param {Document} definition
 * @param {Collector} collector
 * @returns {string} the name of the interface
 */
function define(definition, collector) {
  const { source, schema } = definition;
  const title = schema['title'];

  if (typeof title !== 'string' || !/^[A-Z][A-Za-z0-9]*$/.test(title)) {
    throw new ContractError(source, 'a definition needs a PascalCase `title` — it names the type');
  }

  if (!collector.defined.has(title)) {
    if (schema['type'] !== 'object' || schema['properties'] === undefined) {
      throw new ContractError(source, 'a definition is an object with `properties`');
    }
    // Marked before it is built, so a definition that refers back to itself ends instead of looping.
    collector.defined.add(title);
    rejectUnknownKeywords(source, schema);
    collector.interfaces.push(toInterface(source, title, schema, collector));
  }

  return title;
}

/**
 * The primitive a `const` is a value of; anything but an integer or a boolean is a string.
 *
 * @param {string} declared
 * @returns {ConstType['of']}
 */
function constKind(declared) {
  return declared === 'integer' || declared === 'boolean' ? declared : 'string';
}

/**
 * @param {string} source
 * @param {string} name
 * @param {unknown} values the schema's `enum`
 * @returns {EnumType}
 */
function resolveEnum(source, name, values) {
  if (!Array.isArray(values) || values.some((entry) => typeof entry !== 'string')) {
    throw new ContractError(source, `\`${name}\` has an enum that is not a list of strings`);
  }
  return { kind: 'enum', values: /** @type {string[]} */ (values) };
}

/**
 * Resolves a schema of one declared `type`, once `const` and `enum` are ruled out.
 *
 * @typedef {(source: string, name: string, schema: Record<string, unknown>, collector: Collector) => TypeRef} Resolver
 */

/**
 * An array, whose items resolve under the name of the array plus `Item`.
 *
 * @type {Resolver}
 */
function resolveArray(source, name, schema, collector) {
  const items = schema['items'];
  if (typeof items !== 'object' || items === null) {
    throw new ContractError(source, `\`${name}\` is an array without \`items\``);
  }
  // A bound on the items themselves would be read and checked nowhere: a guard checks fields, and
  // an item of a scalar array is not one. Bounding the array, or a field of an object item, is.
  const bounded = [...LIMIT_KEYWORDS_OF_TYPE.keys()].find((keyword) => keyword in items);
  if (bounded !== undefined) {
    throw new ContractError(source, `\`${bounded}\` on the items of \`${name}\` is never checked`);
  }
  return {
    kind: 'array',
    items: resolveType(
      source,
      `${name}Item`,
      /** @type {Record<string, unknown>} */ (items),
      collector,
    ),
  };
}

/**
 * An object, collected as a named interface — or an open map when it declares no properties.
 *
 * @type {Resolver}
 */
function resolveObject(source, name, schema, collector) {
  if (schema['properties'] === undefined) {
    // An object with no declared properties is an open map — `params` of an error, say.
    return { kind: 'record' };
  }
  collector.interfaces.push(toInterface(source, name, schema, collector));
  return { kind: 'object', name };
}

/** @type {ReadonlyMap<string, Resolver>} */
const RESOLVERS = new Map([
  ['string', () => ({ kind: 'string' })],
  ['integer', () => ({ kind: 'integer' })],
  ['boolean', () => ({ kind: 'boolean' })],
  ['array', resolveArray],
  ['object', resolveObject],
]);

/**
 * Reads `x-required-when`, refusing a rule that could never fire.
 *
 * Three refusals, and each one is a rule that would look present and do nothing: a condition on
 * a field nobody declared, a condition that decides on a field nobody declared, and a condition
 * on a field that is already unconditionally required.
 *
 * @param {string} source
 * @param {string} name
 * @param {Record<string, unknown>} schema
 * @param {Set<string>} required
 * @param {Record<string, unknown>} properties
 * @returns {Conditional[]}
 */
function toConditionals(source, name, schema, required, properties) {
  const declared = schema['x-required-when'];

  if (declared === undefined) {
    return [];
  }

  if (!Array.isArray(declared)) {
    throw new ContractError(source, `\`x-required-when\` of \`${name}\` is not a list`);
  }

  return declared.map((entry) => {
    const rule = /** @type {Record<string, unknown>} */ (entry);
    const when = /** @type {Record<string, unknown>} */ (rule['when'] ?? {});

    const field = conditionalField(source, name, rule['field'], required, properties);
    const { whenField, equals, presence } = conditionalTrigger(source, name, when, properties);
    const because = conditionalReason(source, name, rule['because']);

    return { field, whenField, equals, presence, because };
  });
}

/**
 * The field an `x-required-when` rule makes required: declared, and not already required.
 *
 * @param {string} source
 * @param {string} name
 * @param {unknown} field
 * @param {Set<string>} required
 * @param {Record<string, unknown>} properties
 * @returns {string}
 */
function conditionalField(source, name, field, required, properties) {
  if (typeof field !== 'string' || properties[field] === undefined) {
    throw new ContractError(
      source,
      `\`x-required-when\` of \`${name}\` names \`${String(field)}\`, which is never declared`,
    );
  }
  if (required.has(field)) {
    throw new ContractError(
      source,
      `\`${field}\` of \`${name}\` is already required, so the condition can never fire`,
    );
  }
  return field;
}

/**
 * The `when` of an `x-required-when` rule: a declared field, compared with a string or a boolean —
 * or, with `absent: true` or `present: true`, the field being missing or being there.
 *
 * @param {string} source
 * @param {string} name
 * @param {Record<string, unknown>} when
 * @param {Record<string, unknown>} properties
 * @returns {Pick<Conditional, 'whenField' | 'equals' | 'presence'>}
 */
function conditionalTrigger(source, name, when, properties) {
  const whenField = when['field'];
  const equals = when['equals'];

  if (typeof whenField !== 'string' || properties[whenField] === undefined) {
    throw new ContractError(
      source,
      `\`x-required-when\` of \`${name}\` decides on \`${String(whenField)}\`, which is never declared`,
    );
  }
  if (when['absent'] !== undefined || when['present'] !== undefined) {
    return presenceTrigger(source, name, whenField, when);
  }
  if (typeof equals !== 'string' && typeof equals !== 'boolean') {
    throw new ContractError(
      source,
      `\`x-required-when\` of \`${name}\` compares \`${whenField}\` with something that is not a string or a boolean`,
    );
  }
  return { whenField, equals, presence: null };
}

/**
 * A `when` that fires on the deciding field being missing (`absent: true`) or being there
 * (`present: true`), with nothing to compare.
 *
 * `absent: false` would be a rule that says nothing, and two triggers in one rule would leave one
 * of them silently winning — both are refused.
 *
 * @param {string} source
 * @param {string} name
 * @param {string} whenField
 * @param {Record<string, unknown>} when
 * @returns {Pick<Conditional, 'whenField' | 'equals' | 'presence'>}
 */
function presenceTrigger(source, name, whenField, when) {
  const triggers = ['absent', 'present', 'equals'].filter((key) => when[key] !== undefined);
  const presence = /** @type {'absent' | 'present'} */ (triggers[0]);

  if (triggers.length !== 1 || when[presence] !== true) {
    throw new ContractError(
      source,
      `\`x-required-when\` of \`${name}\` on \`${whenField}\` takes one of \`equals\`, \`absent: true\` or \`present: true\``,
    );
  }
  return { whenField, equals: null, presence };
}

/**
 * The bounds a property declares, refusing one its type cannot honour.
 *
 * @param {string} source
 * @param {string} name the field, for the message
 * @param {Record<string, unknown>} property
 * @returns {Limits}
 */
function toLimits(source, name, property) {
  /** @type {Record<string, number>} */
  const limits = {};

  for (const [keyword, bounded] of LIMIT_KEYWORDS_OF_TYPE) {
    const value = property[keyword];
    if (value === undefined) {
      continue;
    }
    if (property['type'] !== bounded) {
      throw new ContractError(source, `\`${keyword}\` of \`${name}\` bounds only a ${bounded}`);
    }
    if (!Number.isInteger(value) || /** @type {number} */ (value) < 0) {
      throw new ContractError(
        source,
        `\`${keyword}\` of \`${name}\` is not a non-negative integer`,
      );
    }
    limits[keyword] = /** @type {number} */ (value);
  }

  return limits;
}

/**
 * The `because` of an `x-required-when` rule, which may not be missing or empty.
 *
 * @param {string} source
 * @param {string} name
 * @param {unknown} because
 * @returns {string}
 */
function conditionalReason(source, name, because) {
  if (typeof because !== 'string' || because === '') {
    throw new ContractError(
      source,
      `\`x-required-when\` of \`${name}\` has no \`because\` — a rule nobody can review is a rule nobody maintains`,
    );
  }
  return because;
}

/**
 * @param {string} source
 * @param {string} name
 * @param {Record<string, unknown>} schema
 * @param {Collector} collector
 * @returns {Interface}
 */
function toInterface(source, name, schema, collector) {
  const properties = /** @type {Record<string, Record<string, unknown>>} */ (
    schema['properties'] ?? {}
  );
  const required = new Set(
    Array.isArray(schema['required']) ? /** @type {string[]} */ (schema['required']) : [],
  );

  for (const field of required) {
    if (properties[field] === undefined) {
      throw new ContractError(source, `\`${field}\` is required but never declared`);
    }
  }

  return {
    name,
    description: String(schema['description'] ?? ''),
    conditionals: toConditionals(source, name, schema, required, properties),
    fields: Object.entries(properties).map(([field, property]) => ({
      name: field,
      required: required.has(field),
      description: String(property['description'] ?? ''),
      type: resolveType(source, `${name}${pascalCase(field)}`, property, collector),
      limits: toLimits(source, `${name}.${field}`, property),
      nullable: nullableOf(source, `${name}.${field}`, property),
    })),
  };
}

/**
 * Whether a property may be `null`: `x-nullable: true`, and nothing else is accepted for it.
 *
 * @param {string} source @param {string} name @param {Record<string, unknown>} property
 */
function nullableOf(source, name, property) {
  const nullable = property['x-nullable'];
  if (nullable !== undefined && typeof nullable !== 'boolean') {
    throw new ContractError(source, `\`${name}\` has an \`x-nullable\` that is not a boolean`);
  }
  return nullable === true;
}

/**
 * @typedef {{ source: string, schema: Record<string, unknown> }} Document
 */

/**
 * What resolving the schemas accumulates: every named interface, dependencies first, and the
 * shared definitions a `$ref` may name — by file name — with the ones already collected.
 *
 * @typedef {object} Collector
 * @property {Interface[]} interfaces
 * @property {ReadonlyMap<string, Document>} definitions
 * @property {Set<string>} defined
 */

/**
 * Builds the model every emitter reads.
 *
 * @param {Document} envelope
 * @param {readonly Document[]} messages in a stable order — the generated files are committed,
 *   so the output has to depend only on the input, never on directory listing order
 * @param {readonly Document[]} [definitions] the shapes of `definitions/`, which a `$ref` names by
 *   file; each becomes one interface, named by its `title`, before any message that uses it
 * @returns {Model}
 */
export function buildModel(envelope, messages, definitions = []) {
  /** @type {Collector} */
  const collector = {
    interfaces: [],
    definitions: new Map(definitions.map((document) => [fileOf(document.source), document])),
    defined: new Set(),
  };
  const { interfaces } = collector;

  const titles = definitions.map((definition) => definition.schema['title']);
  const twice = definitions.find((_, index) => titles.indexOf(titles[index]) !== index);
  if (twice !== undefined) {
    throw new ContractError(
      twice.source,
      `the definition \`${String(twice.schema['title'])}\` is declared twice`,
    );
  }

  const envelopeInterface = toInterface(envelope.source, 'Envelope', envelope.schema, collector);
  const protocolVersion = envelope.schema['x-protocol-version'];
  if (
    typeof protocolVersion !== 'number' ||
    !Number.isInteger(protocolVersion) ||
    protocolVersion < 1
  ) {
    throw new ContractError(envelope.source, '`x-protocol-version` is not a positive integer');
  }

  for (const definition of definitions) {
    define(definition, collector);
  }

  /** @type {Message[]} */
  const built = [];
  /** @type {Alias[]} */
  const aliases = [];

  for (const { source, schema } of messages) {
    const message = toMessage(source, schema);

    if (schema['$ref'] === undefined) {
      interfaces.push(toInterface(source, message.payload, schema, collector));
    } else {
      aliases.push({
        name: message.payload,
        of: aliasTarget(source, message.name, schema, collector),
        description: message.description,
      });
    }

    built.push(message);
  }

  const duplicate = built.find(
    (message, index) => built.findIndex((other) => other.frameType === message.frameType) !== index,
  );
  if (duplicate !== undefined) {
    throw new ContractError(duplicate.name, `\`${duplicate.frameType}\` is declared twice`);
  }

  return { envelope: envelopeInterface, protocolVersion, interfaces, messages: built, aliases };
}

/**
 * The definition a message's bare `$ref` aliases — nothing beside `$ref` but the message's own
 * metadata (`title`, `x-kind`, `x-type`, `x-route`, `description`…), since a message carrying a
 * `type` or `properties` of its own is not aliasing anything, it is declaring its own shape.
 *
 * @param {string} source
 * @param {string} name
 * @param {Record<string, unknown>} schema
 * @param {Collector} collector
 * @returns {string} the aliased interface's name
 */
function aliasTarget(source, name, schema, collector) {
  const extra = Object.keys(schema).find((key) => key !== '$ref' && !METADATA.has(key));
  if (extra !== undefined) {
    throw new ContractError(
      source,
      `\`${name}\` has \`${extra}\` beside a top-level \`$ref\` — a message that aliases a definition declares nothing else`,
    );
  }

  return definitionNameFromRef(source, name, schema['$ref'], collector);
}

/** @param {string} source @returns {string} the file name a `$ref` uses */
function fileOf(source) {
  return source.split('/').at(-1) ?? source;
}

/**
 * Reads what a message schema says about the message itself, refusing one that says too little.
 *
 * @param {string} source
 * @param {Record<string, unknown>} schema
 * @returns {Message}
 */
function toMessage(source, schema) {
  const title = schema['title'];
  const frameKind = schema['x-kind'];
  const frameType = schema['x-type'];

  if (typeof title !== 'string' || title === '') {
    throw new ContractError(source, 'a message schema needs a `title`');
  }
  if (typeof frameType !== 'string' || frameType === '') {
    throw new ContractError(source, 'a message schema needs an `x-type`');
  }
  if (
    typeof frameKind !== 'string' ||
    (!FRAME_KINDS.includes(frameKind) && !PAYLOAD_KINDS.includes(frameKind))
  ) {
    throw new ContractError(
      source,
      `\`x-kind\` is ${JSON.stringify(frameKind)}, which the envelope does not allow (${[...FRAME_KINDS, ...PAYLOAD_KINDS].join(', ')})`,
    );
  }

  return {
    name: title,
    frameKind,
    frameType,
    frame: FRAME_KINDS.includes(frameKind),
    description: String(schema['description'] ?? ''),
    payload: `${title}Payload`,
    timeline: timelineOf(source, frameKind, frameType, schema['x-timeline']),
  };
}

/**
 * The timeline class an event declares, required and exactly one of TIMELINE_CLASSES (plan 27,
 * D-02, S-05, S-06) — `null` for every other `x-kind`, which carries no `x-timeline` at all.
 *
 * @param {string} source
 * @param {string} frameKind
 * @param {string} frameType
 * @param {unknown} declared
 * @returns {'conversation' | 'silent' | null}
 */
function timelineOf(source, frameKind, frameType, declared) {
  if (frameKind !== 'event') {
    if (declared !== undefined) {
      throw new ContractError(
        source,
        `\`${frameType}\` is not an event — \`x-timeline\` means nothing here`,
      );
    }
    return null;
  }

  if (typeof declared !== 'string' || !TIMELINE_CLASSES.includes(declared)) {
    throw new ContractError(
      source,
      `\`${frameType}\` needs an \`x-timeline\` of exactly one of ${TIMELINE_CLASSES.join(', ')}`,
    );
  }

  return /** @type {'conversation' | 'silent'} */ (declared);
}
