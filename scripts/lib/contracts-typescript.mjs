/**
 * Emits the TypeScript half of `packages/contracts` from the shared model.
 *
 * The guards check the **shape** of required fields, and the `const` values that carry
 * compatibility meaning — `v: 1`. They deliberately do not check enum membership, and they
 * ignore unknown fields: a client must accept a frame carrying something it has never heard of,
 * or no event could ever be added without breaking an app already published to a store
 * (docs/architecture/shared/05-websocket-protocol.md#versionamento-e-geração-de-tipos).
 */

import {
  BANNER,
  boundedFields,
  conditionPhrase,
  docComment as comment,
} from './contracts-emit.mjs';

/**
 * The type of a readonly array of [items].
 *
 * @param {import('./contracts-model.mjs').TypeRef} items
 * @returns {string}
 */
function arrayExpression(items) {
  // A union of items is parenthesised: `'a' | 'b'[]` would be a string or an array of `'b'`.
  const item = typeExpression(items);
  return `readonly ${items.kind === 'enum' ? `(${item})` : item}[]`;
}

/**
 * @param {import('./contracts-model.mjs').TypeRef} type
 * @returns {string}
 */
function typeExpression(type) {
  switch (type.kind) {
    case 'string':
      return 'string';
    case 'integer':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'record':
      return 'Readonly<Record<string, unknown>>';
    case 'const':
      return typeof type.value === 'string' ? `'${type.value}'` : String(type.value);
    case 'enum':
      return type.values.map((value) => `'${value}'`).join(' | ');
    case 'array':
      return arrayExpression(type.items);
    case 'object':
      return type.name;
  }
}

/**
 * @param {import('./contracts-model.mjs').Interface} declaration
 * @returns {string}
 */
function emitInterface(declaration) {
  // A payload with no field — a command that only names itself — is an empty record: an empty
  // interface would accept any value at all, a string included, and the lint refuses it.
  if (declaration.fields.length === 0) {
    return [
      ...comment(declaration.description, '', 'block'),
      `export type ${declaration.name} = Readonly<Record<string, never>>;`,
    ].join('\n');
  }

  const lines = [
    ...comment(declaration.description, '', 'block'),
    `export interface ${declaration.name} {`,
  ];

  for (const field of declaration.fields) {
    lines.push(...comment(field.description, '  ', 'block'));
    lines.push(
      `  readonly ${field.name}${field.required ? '' : '?'}: ${typeExpression(field.type)}${field.nullable ? ' | null' : ''};`,
    );
  }

  lines.push('}');
  return lines.join('\n');
}

/**
 * The helpers a guard may call, each emitted once and only into a file that uses it.
 *
 * They exist so that a guard is a flat **list** of conditions, with no `&&` or `||` of its own:
 * a guard that chains its checks with operators grows one branch per field, and the complexity
 * gate (plan 05, D-10) would then fail on whichever payload happens to have the most fields.
 * With the operators here, every guard has the same small complexity, however many fields it
 * checks.
 */
const GUARD_HELPERS = [
  {
    name: 'nullOr',
    source: [
      '/** Whether a field that may be `null` is, or passed its own check. */',
      'function nullOr(value: unknown, passed: boolean): boolean {',
      '  return value === null || passed;',
      '}',
    ],
  },
  {
    name: 'isNonNullObject',
    source: [
      '/** Whether `value` is an object and not `null` — the one case `typeof` alone gets wrong. */',
      'function isNonNullObject(value: unknown): value is Readonly<Record<string, unknown>> {',
      "  return typeof value === 'object' && value !== null;",
      '}',
    ],
  },
  {
    name: 'withinMaxItems',
    source: [
      "/** Whether a list, when it is one, holds at most `max` items. Anything else is the shape check's to refuse. */",
      'function withinMaxItems(value: unknown, max: number): boolean {',
      '  return !Array.isArray(value) || value.length <= max;',
      '}',
    ],
  },
  {
    name: 'withMinItems',
    source: [
      "/** Whether a list, when it is one, holds at least `min` items. Anything else is the shape check's to refuse. */",
      'function withMinItems(value: unknown, min: number): boolean {',
      '  return !Array.isArray(value) || value.length >= min;',
      '}',
    ],
  },
  {
    name: 'withinMaxLength',
    source: [
      '/** Whether a string, when it is one, is at most `max` characters long. */',
      'function withinMaxLength(value: unknown, max: number): boolean {',
      "  return typeof value !== 'string' || value.length <= max;",
      '}',
    ],
  },
  {
    name: 'atLeast',
    source: [
      '/** Whether a number, when it is one, is at least `min`. */',
      'function atLeast(value: unknown, min: number): boolean {',
      "  return typeof value !== 'number' || value >= min;",
      '}',
    ],
  },
  {
    name: 'requiredWhen',
    source: [
      '/** Whether a conditional requirement holds: when it `applies`, its field has to be `present`. */',
      'function requiredWhen(applies: boolean, present: boolean): boolean {',
      '  return !applies || present;',
      '}',
    ],
  },
];

/**
 * The runtime check for one field of a guard — an expression that is true when the field has the
 * required shape — or null when the field carries no checkable shape.
 *
 * @param {import('./contracts-model.mjs').Field} field
 * @returns {string | null}
 */
function fieldCheck(field) {
  const access = `record['${field.name}']`;

  switch (field.type.kind) {
    case 'string':
    case 'enum':
      return `typeof ${access} === 'string'`;
    case 'integer':
      return `typeof ${access} === 'number'`;
    case 'boolean':
      return `typeof ${access} === 'boolean'`;
    case 'const':
      return `${access} === ${typeof field.type.value === 'string' ? `'${String(field.type.value)}'` : String(field.type.value)}`;
    case 'record':
      return `isNonNullObject(${access})`;
    case 'array':
      return `Array.isArray(${access})`;
    case 'object':
      return `is${field.type.name}(${access})`;
  }
}

/**
 * The check of a field that may be `null`: `null`, or what the field's own check accepts.
 *
 * @param {import('./contracts-model.mjs').Field} field
 * @param {string | null} check
 * @returns {string | null}
 */
function nullableCheck(field, check) {
  return field.nullable && check !== null ? `nullOr(record['${field.name}'], ${check})` : check;
}

/**
 * The runtime check for one conditional requirement: true unless the deciding field has the value
 * that makes the other one mandatory and the other one is missing or of the wrong shape.
 *
 * The field is known to exist — `buildModel` refuses a rule that names one nobody declared, which
 * is why there is no branch for it here.
 *
 * @param {import('./contracts-model.mjs').Interface} declaration
 * @param {import('./contracts-model.mjs').Conditional} conditional
 * @returns {string}
 */
function conditionalCheck(declaration, conditional) {
  const field = /** @type {import('./contracts-model.mjs').Field} */ (
    declaration.fields.find((candidate) => candidate.name === conditional.field)
  );

  return `requiredWhen(${triggerExpression(conditional)}, ${String(fieldCheck(field))})`;
}

/**
 * When a rule fires: the deciding field equal to the value — quoted when it is a string —, or the
 * field missing, or there.
 *
 * @param {import('./contracts-model.mjs').Conditional} conditional
 * @returns {string}
 */
function triggerExpression(conditional) {
  const decides = `record['${conditional.whenField}']`;

  if (conditional.presence !== null) {
    return `${decides} ${conditional.presence === 'absent' ? '===' : '!=='} undefined`;
  }
  return typeof conditional.equals === 'string'
    ? `${decides} === '${conditional.equals}'`
    : `${decides} === ${String(conditional.equals)}`;
}

/** The helper each bound is checked with. */
const LIMIT_HELPERS = {
  maxItems: 'withinMaxItems',
  minItems: 'withMinItems',
  maxLength: 'withinMaxLength',
  minimum: 'atLeast',
};

/**
 * The runtime checks of the bounds of one field, one per bound. A field that is absent passes —
 * whether it may be absent is the required and conditional checks' question, not this one's.
 *
 * @param {import('./contracts-model.mjs').Field} field
 * @returns {string[]}
 */
function limitChecks(field) {
  return Object.entries(field.limits).map(
    ([keyword, bound]) =>
      `${LIMIT_HELPERS[/** @type {keyof typeof LIMIT_HELPERS} */ (keyword)]}(record['${field.name}'], ${String(bound)})`,
  );
}

/**
 * The bounds of a declaration as a constant, so a validator of its own — the backend's, which has to
 * answer every invalid field and not only the first — reads the number from here instead of
 * repeating it.
 *
 * @param {import('./contracts-model.mjs').Interface} declaration
 * @returns {string[]} empty when no field of the declaration is bounded
 */
function emitLimits(declaration) {
  const bounded = boundedFields(declaration);
  if (bounded.length === 0) {
    return [];
  }

  return [
    `/** The bounds the schema gives the fields of {@link ${declaration.name}}. */`,
    `export const ${screamingSnake(declaration.name)}_LIMITS = {`,
    ...bounded.map(
      (field) =>
        `  ${field.name}: { ${Object.entries(field.limits)
          .map(([keyword, bound]) => `${keyword}: ${String(bound)}`)
          .join(', ')} },`,
    ),
    '} as const;',
    '',
  ];
}

/** @param {string} text e.g. `SessionPromptPayload` @returns {string} e.g. `SESSION_PROMPT_PAYLOAD` */
function screamingSnake(text) {
  return text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

/**
 * @param {import('./contracts-model.mjs').Interface} declaration
 * @returns {string}
 */
function emitGuard(declaration) {
  const checks = [
    ...declaration.fields
      .filter((field) => field.required)
      .map((field) => nullableCheck(field, fieldCheck(field)))
      .filter((check) => check !== null),
    ...declaration.conditionals.map((conditional) => conditionalCheck(declaration, conditional)),
    ...declaration.fields.flatMap(limitChecks),
  ];

  const lines = [
    '/**',
    ` * Whether \`value\` carries every required field of {@link ${declaration.name}}. Unknown fields are accepted.`,
    ...declaration.conditionals.flatMap((conditional) => [
      ' *',
      ` * \`${conditional.field}\` is also required when \`${conditional.whenField}\` ${conditionPhrase(conditional)} — ${conditional.because}.`,
    ]),
    ' */',
    `export function is${declaration.name}(value: unknown): value is ${declaration.name} {`,
    `  if (typeof value !== 'object' || value === null) {`,
    '    return false;',
    '  }',
    '',
    ...(checks.length === 0
      ? ['  return true;']
      : [
          '  const record = value as Readonly<Record<string, unknown>>;',
          '',
          '  return [',
          ...checks.map((check) => `    ${check},`),
          '  ].every(Boolean);',
        ]),
    '}',
  ];

  return lines.join('\n');
}

/**
 * @param {import('./contracts-model.mjs').Message} message
 * @returns {string}
 */
function emitFrame(message) {
  // `Omit` rather than a plain `extends`: the envelope declares `payload` as an open record, and
  // a subtype may not narrow an inherited property to something incompatible with it.
  return [
    ...comment(message.description, '', 'block'),
    `export interface ${message.name}Frame extends Omit<Envelope, 'kind' | 'type' | 'payload'> {`,
    `  readonly kind: '${message.frameKind}';`,
    `  readonly type: '${message.frameType}';`,
    `  readonly payload: ${message.payload};`,
    '}',
    '',
    `/** Whether \`value\` is a {@link ${message.name}Frame}. */`,
    `export function is${message.name}Frame(value: unknown): value is ${message.name}Frame {`,
    '  if (!isEnvelope(value)) {',
    '    return false;',
    '  }',
    '',
    '  return (',
    `    value.kind === '${message.frameKind}' &&`,
    `    value.type === '${message.frameType}' &&`,
    `    is${message.payload}(value.payload)`,
    '  );',
    '}',
  ].join('\n');
}

/**
 * @param {import('./contracts-model.mjs').Alias} alias
 * @returns {string}
 */
function emitAlias(alias) {
  return [
    ...comment(alias.description, '', 'block'),
    `export type ${alias.name} = ${alias.of};`,
    '',
    `/** Whether \`value\` is a {@link ${alias.name}}. */`,
    `export const is${alias.name} = is${alias.of};`,
  ].join('\n');
}

/**
 * The payload of every event, by its `type` — what lets a producer be told by the compiler that an
 * event it emits is one of the contract, with the payload the contract declares (plan 28, S-29).
 *
 * @param {readonly import('./contracts-model.mjs').Message[]} frames
 * @returns {string[]}
 */
function emitEventPayloads(frames) {
  const events = frames.filter((message) => message.frameKind === 'event');
  return [
    '/** The payload of every event of the contract, by its `type`. */',
    'export interface EventPayloads {',
    ...events.map((message) => `  '${message.frameType}': ${message.payload};`),
    '}',
    '',
  ];
}

/**
 * The `type` of every event classified `silent` (plan 27, D-02, F1 · B-03) — screen state, never the
 * conversation's timeline. A client checks this list **before** treating an event it has no reader
 * for as unknown: silent is a known, deliberate absence, not a gap in the contract.
 *
 * @param {readonly import('./contracts-model.mjs').Message[]} frames
 * @returns {string[]}
 */
function emitSilentEventTypes(frames) {
  const silent = frames.filter((message) => message.timeline === 'silent');
  return [
    "/** Every event's `type` that is screen state, never the conversation's timeline (plan 27, D-02). */",
    'export const SILENT_EVENT_TYPES = [',
    ...silent.map((message) => `  '${message.frameType}',`),
    '] as const;',
    '',
  ];
}

/**
 * The whole generated TypeScript file.
 *
 * @param {import('./contracts-model.mjs').Model} model
 * @returns {string}
 */
export function emitTypeScript(model) {
  const declarations = [model.envelope, ...model.interfaces];
  // A payload-only contract has a type and a guard and no frame: see PAYLOAD_KINDS.
  const frames = model.messages.filter((message) => message.frame);
  const guards = declarations.map((declaration) => emitGuard(declaration));

  const blocks = [
    BANNER,
    '',
    `/** The protocol version this build speaks. */`,
    `export const PROTOCOL_VERSION = ${String(model.protocolVersion)};`,
    '',
    `/** Every \`type\` the generated frames cover, for exhaustiveness at the call site. */`,
    `export const FRAME_TYPES = [`,
    ...frames.map((message) => `  '${message.frameType}',`),
    `] as const;`,
    '',
    ...declarations.flatMap((declaration) => [emitInterface(declaration), '']),
    ...declarations.flatMap(emitLimits),
    ...GUARD_HELPERS.filter((helper) =>
      guards.some((guard) => guard.includes(`${helper.name}(`)),
    ).flatMap((helper) => [...helper.source, '']),
    ...guards.flatMap((guard) => [guard, '']),
    ...model.aliases.flatMap((alias) => [emitAlias(alias), '']),
    ...frames.flatMap((message) => [emitFrame(message), '']),
    ...emitEventPayloads(frames),
    ...emitSilentEventTypes(frames),
  ];

  return `${blocks.join('\n').trimEnd()}\n`;
}
