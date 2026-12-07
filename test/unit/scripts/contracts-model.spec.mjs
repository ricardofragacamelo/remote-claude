import { describe, expect, it } from 'vitest';

import { ContractError, FRAME_KINDS, buildModel } from '../../../scripts/lib/contracts-model.mjs';

/** @param {Record<string, unknown>} schema */
function envelope(schema = {}) {
  return {
    source: 'envelope.schema.json',
    schema: {
      title: 'Envelope',
      'x-protocol-version': 1,
      type: 'object',
      required: ['v', 'kind', 'type'],
      properties: {
        v: { type: 'integer', const: 1 },
        kind: { type: 'string', enum: FRAME_KINDS },
        type: { type: 'string' },
        payload: { type: 'object' },
      },
      ...schema,
    },
  };
}

/** @param {Record<string, unknown>} schema */
function message(schema) {
  return { source: 'commands/thing.schema.json', schema };
}

describe('buildModel', () => {
  it('turns the envelope into an interface, required and optional apart', () => {
    const model = buildModel(envelope(), []);

    expect(model.envelope.name).toBe('Envelope');
    expect(model.envelope.fields.map((field) => [field.name, field.required])).toEqual([
      ['v', true],
      ['kind', true],
      ['type', true],
      ['payload', false],
    ]);
  });

  it('reads a const as a literal, which is what pins the protocol version', () => {
    const model = buildModel(envelope(), []);
    const version = model.envelope.fields.find((field) => field.name === 'v');

    expect(version?.type).toEqual({ kind: 'const', value: 1, of: 'integer' });
  });

  it('reads an object with no declared properties as an open map', () => {
    const model = buildModel(envelope(), []);
    const payload = model.envelope.fields.find((field) => field.name === 'payload');

    expect(payload?.type).toEqual({ kind: 'record' });
  });

  it('names a nested object after the property that holds it', () => {
    const model = buildModel(envelope(), [
      message({
        title: 'Thing',
        'x-kind': 'command',
        'x-type': 'thing.do',
        type: 'object',
        required: ['client'],
        properties: {
          client: {
            type: 'object',
            required: ['kind'],
            properties: { kind: { type: 'string' } },
          },
        },
      }),
    ]);

    expect(model.interfaces.map((declaration) => declaration.name)).toEqual([
      'ThingPayloadClient',
      'ThingPayload',
    ]);
  });

  it('declares a nested type before the interface that uses it', () => {
    const model = buildModel(envelope(), [
      message({
        title: 'Thing',
        'x-kind': 'event',
        'x-type': 'thing.happened',
        'x-timeline': 'silent',
        type: 'object',
        properties: { inner: { type: 'object', properties: { a: { type: 'string' } } } },
      }),
    ]);
    const names = model.interfaces.map((declaration) => declaration.name);

    expect(names.indexOf('ThingPayloadInner')).toBeLessThan(names.indexOf('ThingPayload'));
  });

  it('carries the frame kind and type onto the message', () => {
    const model = buildModel(envelope(), [
      message({
        title: 'ConnectionReady',
        'x-kind': 'ack',
        'x-type': 'connection.ready',
        type: 'object',
        properties: {},
      }),
    ]);

    expect(model.messages).toEqual([
      {
        name: 'ConnectionReady',
        frameKind: 'ack',
        frameType: 'connection.ready',
        frame: true,
        description: '',
        payload: 'ConnectionReadyPayload',
        timeline: null,
      },
    ]);
  });

  // A payload-only contract: one shape in three languages, travelling over HTTP. Device
  // registration is the case it exists for — the device has to exist before it can decide
  // anything, so it cannot arrive on the socket.
  it('accepts a payload-only kind, and marks it as not a frame', () => {
    const model = buildModel(envelope(), [
      message({
        title: 'DeviceRegister',
        'x-kind': 'http',
        'x-type': 'device.register',
        type: 'object',
        properties: { installId: { type: 'string' } },
      }),
    ]);

    expect(model.messages).toEqual([
      {
        name: 'DeviceRegister',
        frameKind: 'http',
        frameType: 'device.register',
        frame: false,
        description: '',
        payload: 'DeviceRegisterPayload',
        timeline: null,
      },
    ]);
    expect(model.interfaces.map((declaration) => declaration.name)).toContain(
      'DeviceRegisterPayload',
    );
  });

  it('reads an array of objects as a list of a named type', () => {
    const model = buildModel(envelope(), [
      message({
        title: 'Thing',
        'x-kind': 'error',
        'x-type': 'error',
        type: 'object',
        properties: {
          details: {
            type: 'array',
            items: { type: 'object', properties: { field: { type: 'string' } } },
          },
        },
      }),
    ]);
    const details = model.interfaces
      .find((declaration) => declaration.name === 'ThingPayload')
      ?.fields.find((field) => field.name === 'details');

    expect(details?.type).toEqual({
      kind: 'array',
      items: { kind: 'object', name: 'ThingPayloadDetailsItem' },
    });
  });

  it('refuses a kind the envelope does not allow, instead of generating it', () => {
    expect(() =>
      buildModel(envelope(), [
        message({ title: 'Thing', 'x-kind': 'telegram', 'x-type': 'thing', type: 'object' }),
      ]),
    ).toThrow(ContractError);
  });

  it('names the offending file and the allowed kinds when it refuses one', () => {
    const failure = (() => {
      try {
        buildModel(envelope(), [
          message({ title: 'Thing', 'x-kind': 'telegram', 'x-type': 'thing', type: 'object' }),
        ]);
        return null;
      } catch (error) {
        return /** @type {ContractError} */ (error);
      }
    })();

    expect(failure?.message).toContain('commands/thing.schema.json');
    expect(failure?.message).toContain('command, event, request, response, ack, error, http');
  });

  it('refuses a message with no x-type', () => {
    expect(() =>
      buildModel(envelope(), [message({ title: 'Thing', 'x-kind': 'command', type: 'object' })]),
    ).toThrow(/needs an `x-type`/);
  });

  // Plan 27, F1 — every event needs exactly one timeline class (D-02, S-05, S-06).
  it('refuses an event with no x-timeline at all', () => {
    expect(() =>
      buildModel(envelope(), [
        message({ title: 'Thing', 'x-kind': 'event', 'x-type': 'thing.happened', type: 'object' }),
      ]),
    ).toThrow(/needs an `x-timeline` of exactly one of conversation, silent/);
  });

  it('refuses an event classified as neither conversation nor silent', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'event',
          'x-type': 'thing.happened',
          'x-timeline': 'both',
          type: 'object',
        }),
      ]),
    ).toThrow(/needs an `x-timeline` of exactly one of conversation, silent/);
  });

  it('refuses an event classified in both classes at once, same as any other invalid value', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'event',
          'x-type': 'thing.happened',
          'x-timeline': ['conversation', 'silent'],
          type: 'object',
        }),
      ]),
    ).toThrow(/needs an `x-timeline` of exactly one of conversation, silent/);
  });

  it('accepts an event classified conversation or silent, and reads it onto the message', () => {
    const model = buildModel(envelope(), [
      message({
        title: 'Thing',
        'x-kind': 'event',
        'x-type': 'thing.happened',
        'x-timeline': 'conversation',
        type: 'object',
      }),
    ]);

    expect(model.messages[0]?.timeline).toBe('conversation');
  });

  it('refuses x-timeline on anything that is not an event', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          'x-timeline': 'conversation',
          type: 'object',
        }),
      ]),
    ).toThrow(/is not an event — `x-timeline` means nothing here/);
  });

  it('leaves timeline null for every frame kind that is not an event', () => {
    const model = buildModel(envelope(), [
      message({ title: 'Thing', 'x-kind': 'command', 'x-type': 'thing.do', type: 'object' }),
    ]);

    expect(model.messages[0]?.timeline).toBeNull();
  });

  it('refuses a message with no title, which is what every generated name comes from', () => {
    expect(() =>
      buildModel(envelope(), [
        message({ 'x-kind': 'command', 'x-type': 'thing.do', type: 'object' }),
      ]),
    ).toThrow(/needs a `title`/);
  });

  it('refuses two messages claiming the same frame type', () => {
    const duplicate = {
      'x-kind': 'command',
      'x-type': 'thing.do',
      type: 'object',
      properties: {},
    };

    expect(() =>
      buildModel(envelope(), [
        message({ title: 'One', ...duplicate }),
        message({ title: 'Two', ...duplicate }),
      ]),
    ).toThrow(/declared twice/);
  });

  it('refuses a keyword outside the supported subset, rather than quietly dropping it', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          type: 'object',
          properties: { token: { type: 'string', pattern: '^x' } },
        }),
      ]),
    ).toThrow(/pattern.*outside the supported/);
  });

  it('refuses a property with no type', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          type: 'object',
          properties: { token: { description: 'no type here' } },
        }),
      ]),
    ).toThrow(/declares no `type`/);
  });

  it('refuses an array with no items', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          type: 'object',
          properties: { list: { type: 'array' } },
        }),
      ]),
    ).toThrow(/without `items`/);
  });

  it('refuses a required field that is never declared', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          type: 'object',
          required: ['ghost'],
          properties: {},
        }),
      ]),
    ).toThrow(/`ghost` is required but never declared/);
  });

  it('refuses an unsupported type', () => {
    expect(() =>
      buildModel(envelope(), [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          type: 'object',
          properties: { amount: { type: 'number' } },
        }),
      ]),
    ).toThrow(/unsupported type `number`/);
  });

  it('builds nothing but the envelope when there are no messages', () => {
    const model = buildModel(envelope(), []);

    expect(model.messages).toEqual([]);
    expect(model.interfaces).toEqual([]);
  });
});

/**
 * `x-required-when` — the conditional requirement, read from the schema.
 *
 * The contract has two of them and they are the reason the keyword exists: `seq` is required on an
 * `event`, and `reason` is required on a `deny`. Spreading either across three hand-written
 * validators is how a rule ends up holding in two languages and not the third.
 */
describe('buildModel with a conditional requirement', () => {
  /** @param {Record<string, unknown>} rule */
  const withRule = (rule) =>
    envelope({
      required: ['v', 'kind', 'type'],
      properties: {
        v: { type: 'integer', const: 1 },
        kind: { type: 'string', enum: FRAME_KINDS },
        type: { type: 'string' },
        seq: { type: 'integer' },
        payload: { type: 'object' },
      },
      'x-required-when': [rule],
    });

  const seqOnEvent = {
    field: 'seq',
    when: { field: 'kind', equals: 'event' },
    because: 'replay is built on it',
  };

  it('reads the rule onto the interface', () => {
    const model = buildModel(withRule(seqOnEvent), []);

    expect(model.envelope.conditionals).toEqual([
      {
        field: 'seq',
        whenField: 'kind',
        equals: 'event',
        presence: null,
        because: 'replay is built on it',
      },
    ]);
  });

  it('leaves the field optional — conditional is not the same as required', () => {
    const model = buildModel(withRule(seqOnEvent), []);
    const seq = model.envelope.fields.find((field) => field.name === 'seq');

    expect(seq?.required).toBe(false);
  });

  it('gives an interface with no rule an empty list, never undefined', () => {
    const model = buildModel(envelope(), []);

    expect(model.envelope.conditionals).toEqual([]);
  });

  it('accepts a rule that decides on a boolean', () => {
    const model = buildModel(
      envelope({
        required: ['auto'],
        properties: { auto: { type: 'boolean' }, resolvedBy: { type: 'string' } },
        'x-required-when': [
          {
            field: 'resolvedBy',
            when: { field: 'auto', equals: false },
            because: 'a decision a human made has an author',
          },
        ],
      }),
      [],
    );

    expect(model.envelope.conditionals[0]?.equals).toBe(false);
  });

  it('refuses a rule on a field that is never declared', () => {
    expect(() => buildModel(withRule({ ...seqOnEvent, field: 'nowhere' }), [])).toThrow(
      ContractError,
    );
  });

  it('refuses a rule that decides on a field that is never declared', () => {
    expect(() =>
      buildModel(withRule({ ...seqOnEvent, when: { field: 'nowhere', equals: 'event' } }), []),
    ).toThrow(ContractError);
  });

  it('refuses a rule on a field that is already required, because it could never fire', () => {
    expect(() => buildModel(withRule({ ...seqOnEvent, field: 'type' }), [])).toThrow(ContractError);
  });

  it('refuses a rule that compares against something that is neither string nor boolean', () => {
    expect(() =>
      buildModel(withRule({ ...seqOnEvent, when: { field: 'kind', equals: 7 } }), []),
    ).toThrow(ContractError);
  });

  it('refuses a rule with no because — a rule nobody can review is a rule nobody maintains', () => {
    expect(() => buildModel(withRule({ ...seqOnEvent, because: undefined }), [])).toThrow(
      ContractError,
    );
  });

  it('refuses a rule whose because is empty, which is the same as not having one', () => {
    expect(() => buildModel(withRule({ ...seqOnEvent, because: '' }), [])).toThrow(ContractError);
  });

  it('refuses an x-required-when that is not a list', () => {
    expect(() => buildModel(envelope({ 'x-required-when': { field: 'seq' } }), [])).toThrow(
      ContractError,
    );
  });

  it('names the offending file when it refuses one', () => {
    expect(() => buildModel(withRule({ ...seqOnEvent, field: 'nowhere' }), [])).toThrow(
      /envelope\.schema\.json/,
    );
  });

  it('reads a rule that fires on the deciding field being absent', () => {
    const model = buildModel(
      withRule({ ...seqOnEvent, when: { field: 'kind', absent: true } }),
      [],
    );

    expect(model.envelope.conditionals[0]).toMatchObject({ equals: null, presence: 'absent' });
  });

  it('reads a rule that fires on the deciding field being present', () => {
    const model = buildModel(
      withRule({ ...seqOnEvent, when: { field: 'kind', present: true } }),
      [],
    );

    expect(model.envelope.conditionals[0]).toMatchObject({ equals: null, presence: 'present' });
  });

  it.each([
    ['absent: false, which says nothing', { field: 'kind', absent: false }],
    ['present: false, which says nothing', { field: 'kind', present: false }],
    ['absent beside equals — two triggers', { field: 'kind', absent: true, equals: 'event' }],
    ['absent beside present — two triggers', { field: 'kind', absent: true, present: true }],
  ])('refuses a presence rule with %s', (_case, when) => {
    expect(() => buildModel(withRule({ ...seqOnEvent, when }), [])).toThrow(
      /takes one of `equals`, `absent: true` or `present: true`/,
    );
  });
});

/**
 * The bounds a field may declare — `maxItems`, `minItems`, `maxLength`, `minimum` — read off the schema so that
 * a ceiling is written once for three languages (plan 08, B-01).
 */
describe('buildModel with bounds', () => {
  /** @param {Record<string, unknown>} property */
  const withProperty = (property) =>
    buildModel(envelope(), [
      message({
        title: 'Thing',
        'x-kind': 'command',
        'x-type': 'thing.do',
        type: 'object',
        properties: { bounded: property },
      }),
    ]);

  /** @param {Record<string, unknown>} property */
  const limitsOf = (property) =>
    withProperty(property)
      .interfaces.at(-1)
      ?.fields.find((field) => field.name === 'bounded')?.limits;

  it('reads maxItems on an array', () => {
    expect(limitsOf({ type: 'array', maxItems: 20, items: { type: 'string' } })).toEqual({
      maxItems: 20,
    });
  });

  it('reads minItems on an array, beside maxItems', () => {
    expect(
      limitsOf({ type: 'array', minItems: 2, maxItems: 4, items: { type: 'string' } }),
    ).toEqual({ maxItems: 4, minItems: 2 });
  });

  it('reads maxLength on a string', () => {
    expect(limitsOf({ type: 'string', maxLength: 200 })).toEqual({ maxLength: 200 });
  });

  it('reads minimum on an integer, including zero', () => {
    expect(limitsOf({ type: 'integer', minimum: 0 })).toEqual({ minimum: 0 });
  });

  it('gives a field with no bound an empty set, never undefined', () => {
    expect(limitsOf({ type: 'string' })).toEqual({});
  });

  it.each([
    ['maxLength', 'integer', { type: 'integer', maxLength: 3 }],
    ['maxItems', 'string', { type: 'string', maxItems: 3 }],
    ['minItems', 'string', { type: 'string', minItems: 3 }],
    ['minimum', 'string', { type: 'string', minimum: 1 }],
  ])('refuses %s on a %s, where it would mean nothing', (keyword, _type, property) => {
    expect(() => withProperty(property)).toThrow(
      new RegExp(`\`${keyword}\` of \`ThingPayload\\.bounded\` bounds only`),
    );
  });

  it.each([
    ['a negative bound', -1],
    ['a fractional bound', 1.5],
    ['a bound that is not a number', '20'],
  ])('refuses %s', (_case, bound) => {
    expect(() => withProperty({ type: 'string', maxLength: bound })).toThrow(
      /is not a non-negative integer/,
    );
  });

  it('refuses a bound on the items of an array, which no guard would ever check', () => {
    expect(() => withProperty({ type: 'array', items: { type: 'string', maxLength: 3 } })).toThrow(
      /`maxLength` on the items of `ThingPayloadBounded` is never checked/,
    );
  });
});

/**
 * A shape several messages share, written once in `definitions/` and named by `$ref` — the answers
 * to a question travel in the response, the event that settles it and the history (plan 24, D-28).
 */
describe('buildModel with shared definitions', () => {
  /** @param {Record<string, unknown>} schema @param {string} [file] */
  const definition = (schema, file = 'answer.schema.json') => ({
    source: `definitions/${file}`,
    schema: { title: 'Answer', type: 'object', properties: { id: { type: 'string' } }, ...schema },
  });

  /** @param {Record<string, unknown>} properties */
  const using = (properties, definitions = [definition({})]) =>
    buildModel(
      envelope(),
      [
        message({
          title: 'Thing',
          'x-kind': 'command',
          'x-type': 'thing.do',
          type: 'object',
          properties,
        }),
      ],
      definitions,
    );

  it('names the field by the definition, and collects the definition once however often it is used', () => {
    const model = using({
      one: { $ref: '../definitions/answer.schema.json', description: 'the first' },
      many: { type: 'array', items: { $ref: '../definitions/answer.schema.json' } },
    });

    const payload = model.interfaces.find((declared) => declared.name === 'ThingPayload');
    expect(payload?.fields.map((field) => [field.name, field.type, field.description])).toEqual([
      ['one', { kind: 'object', name: 'Answer' }, 'the first'],
      ['many', { kind: 'array', items: { kind: 'object', name: 'Answer' } }, ''],
    ]);
    expect(model.interfaces.filter((declared) => declared.name === 'Answer')).toHaveLength(1);
  });

  it('puts a definition before the message that uses it, and keeps one nobody uses', () => {
    const names = using({ one: { $ref: '../definitions/answer.schema.json' } }, [
      definition({}),
      definition({ title: 'Spare' }, 'spare.schema.json'),
    ]).interfaces.map((declared) => declared.name);

    expect(names.indexOf('Answer')).toBeLessThan(names.indexOf('ThingPayload'));
    expect(names).toContain('Spare');
  });

  it('lets one definition name another by its bare file name', () => {
    const model = using({ one: { $ref: '../definitions/outer.schema.json' } }, [
      definition(
        { title: 'Outer', properties: { inner: { $ref: 'answer.schema.json' } } },
        'outer.schema.json',
      ),
      definition({}),
    ]);

    expect(model.interfaces.find((declared) => declared.name === 'Outer')?.fields[0]?.type).toEqual(
      {
        kind: 'object',
        name: 'Answer',
      },
    );
  });

  it('refuses a $ref to a file that is not a definition', () => {
    expect(() => using({ one: { $ref: '../definitions/missing.schema.json' } })).toThrow(
      /refers to "\.\.\/definitions\/missing\.schema\.json", which is no file of `definitions\/`/,
    );
    expect(() => using({ one: { $ref: '#/$defs/answer' } })).toThrow(/which is no file/);
  });

  it('refuses a keyword beside the $ref, which the definition would silently contradict', () => {
    expect(() =>
      using({ one: { $ref: '../definitions/answer.schema.json', type: 'string' } }),
    ).toThrow(/`ThingPayloadOne` has `type` beside `\$ref`/);
  });

  it.each([
    ['no title', { title: undefined }],
    ['a title that is not PascalCase', { title: 'answer' }],
  ])('refuses a definition with %s', (_case, schema) => {
    expect(() => using({}, [definition(schema)])).toThrow(
      /a definition needs a PascalCase `title`/,
    );
  });

  it('refuses a definition that is not an object with properties', () => {
    expect(() => using({}, [definition({ type: 'string', properties: undefined })])).toThrow(
      /a definition is an object with `properties`/,
    );
  });

  it('refuses two definitions with one title, which would leave one of them unread', () => {
    expect(() => using({}, [definition({}), definition({}, 'other.schema.json')])).toThrow(
      /the definition `Answer` is declared twice/,
    );
  });

  it('lets a field be nullable beside its $ref, since that is a fact about the field, not the shape', () => {
    const model = using({
      one: { $ref: '../definitions/answer.schema.json', 'x-nullable': true },
    });

    const payload = model.interfaces.find((declared) => declared.name === 'ThingPayload');
    expect(payload?.fields[0]).toMatchObject({
      type: { kind: 'object', name: 'Answer' },
      nullable: true,
    });
  });

  it('still refuses a keyword beside $ref that is neither description nor x-nullable', () => {
    expect(() =>
      using({ one: { $ref: '../definitions/answer.schema.json', maxLength: 3 } }),
    ).toThrow(/`ThingPayloadOne` has `maxLength` beside `\$ref`/);
  });
});

describe('buildModel with a message that aliases a definition', () => {
  /** @param {Record<string, unknown>} schema @param {string} [file] */
  const definition = (schema, file = 'answer.schema.json') => ({
    source: `definitions/${file}`,
    schema: { title: 'Answer', type: 'object', properties: { id: { type: 'string' } }, ...schema },
  });

  /** @param {Record<string, unknown>} schema */
  const aliasMessage = (schema) =>
    message({
      title: 'Thing',
      'x-kind': 'command',
      'x-type': 'thing.do',
      $ref: '../definitions/answer.schema.json',
      ...schema,
    });

  it('names the message after the definition, minting no interface of its own', () => {
    const model = buildModel(envelope(), [aliasMessage({})], [definition({})]);

    expect(model.aliases).toEqual([{ name: 'ThingPayload', of: 'Answer', description: '' }]);
    expect(model.interfaces.map((declared) => declared.name)).toEqual(['Answer']);
    expect(model.messages[0]).toMatchObject({ name: 'Thing', payload: 'ThingPayload' });
  });

  it('aliases a format as well — the record of a run is the answer of a route (plan 32, D-35)', () => {
    const model = buildModel(
      envelope(),
      [aliasMessage({ $ref: '../formats/answer.schema.json' })],
      [{ ...definition({}), source: 'formats/answer.schema.json' }],
    );

    expect(model.aliases).toEqual([{ name: 'ThingPayload', of: 'Answer', description: '' }]);
  });

  it('carries the message’s own description onto the alias', () => {
    const model = buildModel(
      envelope(),
      [aliasMessage({ description: 'One answer, by itself.' })],
      [definition({})],
    );

    expect(model.aliases[0]?.description).toBe('One answer, by itself.');
  });

  it('refuses a message that aliases a definition and also declares its own shape', () => {
    expect(() =>
      buildModel(
        envelope(),
        [aliasMessage({ type: 'object', properties: { id: { type: 'string' } } })],
        [definition({})],
      ),
    ).toThrow(
      /`Thing` has `type` beside a top-level `\$ref` — a message that aliases a definition declares nothing else/,
    );
  });

  it('refuses a message whose $ref names no definition, same as a field would', () => {
    expect(() =>
      buildModel(
        envelope(),
        [aliasMessage({ $ref: '../definitions/missing.schema.json' })],
        [definition({})],
      ),
    ).toThrow(
      /refers to "\.\.\/definitions\/missing\.schema\.json", which is no file of `definitions\/`/,
    );
  });
});
