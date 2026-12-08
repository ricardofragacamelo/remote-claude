import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import Ajv2020 from 'ajv/dist/2020';
import type { ErrorObject, ValidateFunction } from 'ajv';

import type { RunRecordSchema, RunSchemaIssue } from '@application/workflow';

type Node = Record<string, unknown>;

/** Where `$ref`s of the contract point: `…/definitions/x.schema.json`, its path in the package. */
const BASE = 'https://remote-claude.local/schema/';

/** The vendor keywords of the contract — metadata to a validator, `x-nullable` translated below. */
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
];

/** The folder of the schemas of the contract, found through the package's own export. */
function schemaRoot(): string {
  const run = createRequire(import.meta.url).resolve(
    '@remote-claude/contracts/formats/run.schema.json',
  );
  return path.resolve(path.dirname(run), '..');
}

/**
 * [node] as the import reads it (B-13): `x-nullable` as "or `null`", and every object that names
 * its properties **closed** — a field it does not have is refused, not carried in. An object with no
 * properties (the inputs, the data of a trigger, an output) stays open: its shape is the workflow's.
 */
function strict(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(strict);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  const node: Node = Object.fromEntries(
    Object.entries(value as Node).map(([key, entry]) => [key, strict(entry)]),
  );
  if (typeof node['properties'] === 'object' && node['additionalProperties'] === undefined) {
    node['additionalProperties'] = false;
  }
  if (node['x-nullable'] !== true) {
    return node;
  }
  if (typeof node['$ref'] === 'string') {
    return { anyOf: [{ $ref: node['$ref'] }, { type: 'null' }] };
  }
  if (typeof node['type'] === 'string') {
    node['type'] = [node['type'], 'null'];
  }
  if (Array.isArray(node['enum'])) {
    node['enum'] = [...(node['enum'] as unknown[]), null];
  }
  return node;
}

/** The decisions a box keeps, as a record of `run@1` must say them — what the import writes back. */
const DECISION_FIELDS: Readonly<Record<string, readonly (string | null)[]>> = {
  status: ['open', 'answered', 'superseded', 'cancelled', 'expired'],
  by: ['user', 'deadline', null],
  from: ['web', 'mobile', null],
};

/** The JSON pointer of an error of ajv: where the value is, or the field it should not have. */
function fieldOf(error: ErrorObject): string {
  const extra = (error.params as { additionalProperty?: unknown }).additionalProperty;
  return typeof extra === 'string' ? `${error.instancePath}/${extra}` : error.instancePath || '/';
}

/**
 * The schema of `remote-claude/run@1` (plan 33, B-13), from the contract, **strict**: every object
 * closed, `maxLength` and types as the contract says — and the decisions' state, author and channel
 * limited to what the box keeps. A problem is its path, never the value (S-71).
 */
export class AjvRunSchema implements RunRecordSchema {
  private readonly validate: ValidateFunction;

  constructor(root: string = schemaRoot()) {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    ajv.addVocabulary(VENDOR_KEYWORDS);
    for (const folder of ['definitions', 'formats']) {
      for (const file of readdirSync(path.join(root, folder))) {
        if (file.endsWith('.schema.json')) {
          const schema = strict(
            JSON.parse(readFileSync(path.join(root, folder, file), 'utf8')),
          ) as Node;
          ajv.addSchema({ ...schema, $id: `${BASE}${folder}/${file}` });
        }
      }
    }
    this.validate = ajv.getSchema(`${BASE}formats/run.schema.json`) as ValidateFunction;
  }

  check(value: unknown): readonly RunSchemaIssue[] {
    const issues = this.validate(value)
      ? []
      : (this.validate.errors ?? []).map((error) => ({ field: fieldOf(error) }));
    return [...dedupe(issues), ...decisionIssues(value)];
  }
}

function dedupe(issues: readonly RunSchemaIssue[]): RunSchemaIssue[] {
  return [...new Map(issues.map((issue) => [issue.field, issue])).values()];
}

/** The fields of the decisions the box would not keep. */
function decisionIssues(value: unknown): RunSchemaIssue[] {
  const decisions = (value as { decisions?: unknown } | null)?.decisions;
  if (!Array.isArray(decisions)) {
    return [];
  }
  return decisions.flatMap((decision: unknown, index) =>
    Object.entries(DECISION_FIELDS).flatMap(([field, allowed]) => {
      const given = (decision as Node | null)?.[field];
      return allowed.includes(given as string | null)
        ? []
        : [{ field: `/decisions/${String(index)}/${field}` }];
    }),
  );
}
