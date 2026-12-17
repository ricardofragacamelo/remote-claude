import type { ZodType } from 'zod';

import type { SettingKind } from '@domain/installation-settings';

/** What the screen needs to ask for a value: its kind, its bounds, its options, its default. */
export interface SettingShape {
  readonly kind: SettingKind;
  readonly min: number | null;
  readonly max: number | null;
  readonly options: readonly string[];
  readonly codeDefault: string | null;
}

/** The part of a zod schema this reads — its definition, and the bounds of a number. */
interface Inspectable {
  readonly _zod: { readonly def: Readonly<Record<string, unknown>> & { readonly type: string } };
  readonly minValue?: number | null;
  readonly maxValue?: number | null;
}

const TEXT: SettingShape = { kind: 'text', min: null, max: null, options: [], codeDefault: null };

/** The safe integers stand for "no bound" in zod: the screen shows none. */
const bound = (value: number | null | undefined): number | null =>
  value === undefined ||
  value === null ||
  !Number.isFinite(value) ||
  Math.abs(value) >= Number.MAX_SAFE_INTEGER
    ? null
    : value;

function literals(def: Inspectable['_zod']['def']): string[] {
  const values = def['values'];
  return Array.isArray(values) ? values.map(String) : [];
}

function unionOf(options: readonly Inspectable[]): SettingShape {
  const shapes = options.map(shapeOf);
  const number = shapes.find((shape) => shape.kind === 'number');
  const words = options.flatMap((option) =>
    option._zod.def.type === 'literal' ? literals(option._zod.def) : [],
  );
  return number === undefined
    ? { ...TEXT, kind: words.length > 0 ? 'option' : 'text', options: words }
    : { ...number, options: words };
}

/** Walks a schema down to what it accepts: a number, a list of words, or text. */
function shapeOf(schema: Inspectable): SettingShape {
  const def = schema._zod.def;
  switch (def.type) {
    case 'number':
      return { ...TEXT, kind: 'number', min: bound(schema.minValue), max: bound(schema.maxValue) };
    case 'enum':
      return {
        ...TEXT,
        kind: 'option',
        options: Object.values(def['entries'] as object).map(String),
      };
    case 'default': {
      const inner = shapeOf(def['innerType'] as Inspectable);
      const fallback = def['defaultValue'];
      return { ...inner, codeDefault: fallback === undefined ? null : String(fallback) };
    }
    case 'optional':
    case 'nullable':
      return shapeOf(def['innerType'] as Inspectable);
    case 'pipe':
      return pipeOf(def['in'] as Inspectable, def['out'] as Inspectable);
    case 'union':
      return unionOf(def['options'] as Inspectable[]);
    default:
      return TEXT;
  }
}

/** A pipe is described by its input, unless the input is a transform and the output tells more. */
function pipeOf(input: Inspectable, output: Inspectable): SettingShape {
  const before = shapeOf(input);
  return input._zod.def.type === 'transform'
    ? { ...shapeOf(output), codeDefault: before.codeDefault }
    : before;
}

/**
 * The shape of one variable, read from the schema that validates it at boot — so the screen never
 * keeps a second copy of the bounds. A variable no schema of the backend reads is free text.
 */
export function describeSetting(schema: ZodType | undefined): SettingShape {
  return schema === undefined ? TEXT : shapeOf(schema as unknown as Inspectable);
}
