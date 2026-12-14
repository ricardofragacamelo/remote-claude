import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020';
import type { ValidateFunction } from 'ajv';

/**
 * The JSON Schemas of `packages/contracts/schema/`, loaded into a full validator — so a test can
 * check a value against the contract as JSON Schema says it, not only as the generated guards do.
 *
 * Two translations, both of what the generator means by its own keywords: `x-nullable` is "this
 * field may also be `null`", and every schema is registered under the address its `$ref`s name it
 * by (`…/definitions/x.schema.json`), which is its path in the repository.
 */

const SCHEMA_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../../packages/contracts/schema',
);

const BASE = 'https://remote-claude.local/schema/';

/** The vendor keywords of the contract — metadata to a JSON Schema validator. */
const VENDOR_KEYWORDS = [
  'x-nullable',
  'x-kind',
  'x-type',
  'x-route',
  'x-timeline',
  'x-protocol-version',
  'x-required-when',
  'x-generate',
  'x-plan',
  'x-control',
];

type Node = Record<string, unknown>;

function nullable(node: Node): Node {
  if (node['x-nullable'] !== true) {
    return node;
  }

  if (typeof node['$ref'] === 'string') {
    return { anyOf: [{ $ref: node['$ref'] }, { type: 'null' }] };
  }

  const widened: Node = { ...node };
  if (typeof node['type'] === 'string') {
    widened['type'] = [node['type'], 'null'];
  }
  if (Array.isArray(node['enum'])) {
    widened['enum'] = [...(node['enum'] as unknown[]), null];
  }
  return widened;
}

function translate(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(translate);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }

  const node = nullable(value as Node);
  return Object.fromEntries(Object.entries(node).map(([key, entry]) => [key, translate(entry)]));
}

function schemaFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return schemaFiles(full);
    }
    return entry.name.endsWith('.schema.json') ? [full] : [];
  });
}

/** A validator with every schema of the contract registered by its path. */
export function contractValidator(): Ajv2020 {
  const ajv = new Ajv2020({
    allErrors: true,
    discriminator: true,
    strict: true,
    strictRequired: false,
    strictTypes: false,
  });
  ajv.addVocabulary(VENDOR_KEYWORDS);

  for (const file of schemaFiles(SCHEMA_ROOT)) {
    const relative = path.relative(SCHEMA_ROOT, file).split(path.sep).join('/');
    const schema = translate(JSON.parse(readFileSync(file, 'utf8'))) as Node;
    ajv.addSchema({ ...schema, $id: `${BASE}${relative}` });
  }

  return ajv;
}

/** The validator of one schema of the contract, by its path under `schema/`. */
export function validatorOf(ajv: Ajv2020, relative: string): ValidateFunction {
  const validate = ajv.getSchema(`${BASE}${relative}`);
  if (validate === undefined) {
    throw new Error(`no schema at ${relative}`);
  }
  return validate;
}
