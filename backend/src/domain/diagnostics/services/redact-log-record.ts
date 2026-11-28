import { isSensitiveName, REDACTED } from '@domain/shared';
import type { LogRecord } from '../value-objects/log-record.value-object';

/** A line as it may leave the machine, and how many marks of redaction it carries. */
export interface RedactedLogRecord {
  readonly record: LogRecord;
  readonly redacted: number;
}

/** One shape of credential in free text, and what it becomes. */
interface Shape {
  readonly pattern: RegExp;
  readonly replacement: string;
}

/** The names a `key=value` or a `"key": "value"` in free text gives a secret away by. */
const SECRET_KEY =
  '(?:access_token|refresh_token|id_token|token|secret|client_secret|password|passwd|api[_-]?key|code_verifier|authorization)';

/**
 * The shapes of a credential in text (plan 18, B-13) — linear patterns only, nothing a crafted line
 * could make backtrack (every repetition next to a name is bounded): a JSON Web Token, an `Authorization: Bearer …` value, a `token=…` of a query
 * string or a form, and a secret's name and value inside JSON written into a message.
 */
const SHAPES: readonly Shape[] = [
  {
    pattern: /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g,
    replacement: REDACTED,
  },
  { pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, replacement: `$1 ${REDACTED}` },
  { pattern: new RegExp(`\\b(${SECRET_KEY})=[^\\s&"',;]+`, 'gi'), replacement: `$1=${REDACTED}` },
  {
    pattern: new RegExp(
      `("[\\w.-]{0,40}${SECRET_KEY}[\\w.-]{0,40}"\\s*:\\s*)"[^"\\\\]{0,4096}"`,
      'gi',
    ),
    replacement: `$1"${REDACTED}"`,
  },
];

/** How deep the walk of `fields` goes; deeper than this, the value is redacted whole. */
const MAX_DEPTH = 8;

/**
 * A line as it may be served (plan 18, B-13): every string of the message, of the `op` and of the
 * fields with what has the **shape** of a credential replaced, and every field with the **name** of
 * a secret replaced whole — what the logger only did for the paths it was told about.
 *
 * The one place the read redacts, before any adapter of output: the page, the facets, the trace,
 * the export and the live follow all go through here, and what it removed never comes back by any
 * route (S-31…S-34). `redacted` counts every mark the line carries — the logger's and this one's.
 */
export function redactLogRecord(record: LogRecord): RedactedLogRecord {
  const counter = { marks: 0 };
  const msg = scrub(record.msg, counter);
  const op = record.op === undefined ? undefined : scrub(record.op, counter);
  const module = record.module === undefined ? undefined : scrub(record.module, counter);
  const fields = walkFields(record.fields, counter, 0);

  return {
    record: {
      ...record,
      msg,
      ...(op === undefined ? {} : { op }),
      ...(module === undefined ? {} : { module }),
      fields,
    },
    redacted: counter.marks,
  };
}

/** A text with every shape of a credential replaced. */
export function redactText(text: string): string {
  return SHAPES.reduce((current, shape) => current.replace(shape.pattern, shape.replacement), text);
}

interface Counter {
  marks: number;
}

function scrub(text: string, counter: Counter): string {
  const clean = redactText(text);
  counter.marks += clean.split(REDACTED).length - 1;
  return clean;
}

function walkFields(
  fields: Readonly<Record<string, unknown>>,
  counter: Counter,
  depth: number,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, walkValue(key, value, counter, depth)]),
  );
}

function walkValue(key: string, value: unknown, counter: Counter, depth: number): unknown {
  if (isSensitiveName(key) || depth >= MAX_DEPTH) {
    return whole(counter);
  }

  return walkAny(value, counter, depth + 1);
}

function walkAny(value: unknown, counter: Counter, depth: number): unknown {
  if (typeof value === 'string') {
    return scrub(value, counter);
  }

  if (Array.isArray(value)) {
    return depth >= MAX_DEPTH
      ? whole(counter)
      : value.map((item) => walkAny(item, counter, depth + 1));
  }

  if (typeof value === 'object' && value !== null) {
    return walkFields(value as Readonly<Record<string, unknown>>, counter, depth);
  }

  return value;
}

function whole(counter: Counter): string {
  counter.marks += 1;
  return REDACTED;
}
