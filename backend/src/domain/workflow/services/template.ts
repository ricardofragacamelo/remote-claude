import { fieldNames, parsePath, valuesAt } from './value-path';
import type { PathSegment } from './value-path';

/**
 * Templates of a workflow (proposal §6.6; plan 32, B-07, D-05): `{{ path | filter }}`, no logic.
 *
 * A language of our own and small on purpose — paths, a closed list of filters, nothing else —
 * so every template can be checked before it runs, the same way on every screen.
 */

/** A filter of an expression, with its one argument when it takes one. */
export interface TemplateFilter {
  readonly name: string;
  readonly argument: string | number | null;
}

/** One `{{ … }}` of a template, parsed. */
export interface TemplateExpression {
  readonly source: string;
  readonly path: readonly PathSegment[];
  readonly filters: readonly TemplateFilter[];
}

/** What is wrong with a template, said as a key and its parameters. */
export interface TemplateProblem {
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** The filters a template may use, and what argument each takes (proposal §6.6). */
export const TEMPLATE_FILTERS: Readonly<Record<string, 'none' | 'number' | 'text'>> = {
  bullets: 'none',
  json: 'none',
  truncate: 'number',
  lower: 'none',
  upper: 'none',
  default: 'text',
  date: 'text',
  last: 'none',
  summaries: 'none',
};

/**
 * The roots a path may start at; inside a loop, `item`, `iteration` and the `as` of a `foreach` too
 * (plan 34). `remediation` is what a person said the step should know — `remediation.guidance`, written by
 * `retryWithGuidance` or the guidance for the next batch (plan 34, B-16, B-17); null otherwise.
 */
export const TEMPLATE_ROOTS = [
  'trigger',
  'inputs',
  'steps',
  'run',
  'workflow',
  'now',
  'remediation',
] as const;

const EXPRESSION = /\{\{([\s\S]*?)\}\}/g;

const FILTER = /^([a-z]+)(?:\(\s*(?:(-?\d+)|"((?:[^"\\]|\\.)*)")\s*\))?$/;

/** A path missing when the template runs — an error of the step, never an empty string (S-21). */
export class TemplateValueMissingError extends Error {
  constructor(readonly path: string) {
    super(`template path ${path} has no value`);
    this.name = 'TemplateValueMissingError';
  }
}

function syntaxProblem(expression: string): TemplateProblem {
  return { messageKey: 'workflow.error.templateInvalid', params: { expression } };
}

function argumentProblem(filter: string): TemplateProblem {
  return { messageKey: 'workflow.error.filterArgument', params: { filter } };
}

/** The argument a filter was written with: a number, a quoted text, or none. */
function argumentOf(match: RegExpExecArray): string | number | null {
  const [, , number, quoted] = match;
  if (number !== undefined) {
    return Number(number);
  }
  return quoted === undefined ? null : quoted.replace(/\\(.)/g, '$1');
}

function kindOf(argument: string | number | null): 'none' | 'number' | 'text' {
  if (argument === null) {
    return 'none';
  }
  return typeof argument === 'number' ? 'number' : 'text';
}

function parseFilter(text: string): TemplateFilter | TemplateProblem {
  const match = FILTER.exec(text.trim());
  const name = match?.[1] ?? '';
  const takes = TEMPLATE_FILTERS[name];

  if (match === null || takes === undefined) {
    return { messageKey: 'workflow.error.filterUnknown', params: { filter: text.trim() } };
  }

  const argument = argumentOf(match);
  if (kindOf(argument) !== takes || (name === 'truncate' && Number(argument) <= 0)) {
    return argumentProblem(name);
  }
  return { name, argument };
}

/** One expression of a template, or what is wrong with it. */
export function parseExpression(source: string): TemplateExpression | TemplateProblem {
  const [head, ...rest] = source.split('|');
  const path = parsePath((head ?? '').trim());

  if (path === null) {
    return syntaxProblem(source.trim());
  }

  const filters: TemplateFilter[] = [];
  for (const text of rest) {
    const filter = parseFilter(text);
    if ('messageKey' in filter) {
      return filter;
    }
    filters.push(filter);
  }

  return { source: source.trim(), path, filters };
}

/** Every expression of [template], with what is wrong with the ones that are not. */
export function analyzeTemplate(template: string): {
  readonly expressions: readonly TemplateExpression[];
  readonly problems: readonly TemplateProblem[];
} {
  const expressions: TemplateExpression[] = [];
  const problems: TemplateProblem[] = [];

  for (const match of template.matchAll(EXPRESSION)) {
    const parsed = parseExpression(match[1] ?? '');
    if ('messageKey' in parsed) {
      problems.push(parsed);
    } else {
      expressions.push(parsed);
    }
  }

  const unclosed = template.replace(EXPRESSION, '');
  if (unclosed.includes('{{') || unclosed.includes('}}')) {
    problems.push(syntaxProblem(template.length > 80 ? `${template.slice(0, 80)}…` : template));
  }

  return { expressions, problems };
}

/** The paths a template reads, as names — what a validation checks against the flow. */
export function pathsRead(template: string): readonly (readonly string[])[] {
  return analyzeTemplate(template).expressions.map((expression) => fieldNames(expression.path));
}

/** Text from another session, made unable to close the `<<< … >>>` it sits in (proposal §15.2). */
export function escapeDelimiters(text: string): string {
  return text.replaceAll('<<<', '<\\<<').replaceAll('>>>', '>\\>>');
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatDate(value: unknown, pattern: string): unknown {
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return pattern
    .replaceAll('YYYY', String(date.getUTCFullYear()))
    .replaceAll('MM', pad(date.getUTCMonth() + 1))
    .replaceAll('DD', pad(date.getUTCDate()))
    .replaceAll('HH', pad(date.getUTCHours()))
    .replaceAll('mm', pad(date.getUTCMinutes()))
    .replaceAll('ss', pad(date.getUTCSeconds()));
}

function render(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return JSON.stringify(value);
}

function isAbsent(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

function truncated(value: unknown, argument: unknown): string {
  const text = render(value);
  const limit = Number(argument);
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function summaries(value: unknown): unknown[] {
  return (Array.isArray(value) ? value : []).map((item: unknown) =>
    typeof item === 'object' && item !== null
      ? (item as Readonly<Record<string, unknown>>)['summary']
      : item,
  );
}

/** What each filter does to a value (proposal §6.6). `summaries` takes the summaries of handoffs (plan 34). */
const FILTERS: Readonly<Record<string, (value: unknown, argument: unknown) => unknown>> = {
  bullets: (value) =>
    (Array.isArray(value) ? value : [value]).map((item) => `- ${render(item)}`).join('\n'),
  json: (value) => JSON.stringify(value),
  truncate: truncated,
  lower: (value) => render(value).toLowerCase(),
  upper: (value) => render(value).toUpperCase(),
  default: (value, argument) => (isAbsent(value) ? argument : value),
  date: (value, argument) => formatDate(value, String(argument)),
  last: (value) => (Array.isArray(value) ? value.at(-1) : value),
  summaries,
};

function applyFilter(value: unknown, filter: TemplateFilter): unknown {
  return (FILTERS[filter.name] as (value: unknown, argument: unknown) => unknown)(
    value,
    filter.argument,
  );
}

/**
 * What [expression] reads from [scope], its filters applied — `''` for an absent value a list or a
 * `default` lets through.
 *
 * @throws {TemplateValueMissingError} a path with no value, and no `default`
 */
export function expressionValue(expression: TemplateExpression, scope: unknown): unknown {
  const [first] = valuesAt(scope, expression.path);
  const value = expression.filters.reduce<unknown>(applyFilter, first);

  // A list that is there renders, even empty — the handoffs of the first batch are none, not missing
  // (plan 34, S-13); so does a `default` the author wrote, even `default("")` (plan 34, S-82);
  // anything else absent is an error of the step (S-21).
  const defaulted = expression.filters.some((filter) => filter.name === 'default');
  if (isAbsent(value) && !Array.isArray(first) && !defaulted) {
    throw new TemplateValueMissingError(expression.source);
  }
  return isAbsent(value) ? '' : value;
}

/** A value as text in a template — a text as it is, anything else as JSON. */
export function renderValue(value: unknown): string {
  return render(value);
}

/** The expression of [source], or the error of the step that holds it. */
function parsedOrMissing(source: string): TemplateExpression {
  const parsed = parseExpression(source);
  if ('messageKey' in parsed) {
    throw new TemplateValueMissingError(source.trim());
  }
  return parsed;
}

/**
 * [template] with every expression replaced by what [wrap] makes of its text — what a prompt does to
 * the answer of a webhook (plan 37, D-12): fences it.
 *
 * @throws {TemplateValueMissingError} as {@link interpolate}
 */
export function interpolateWith(
  template: string,
  scope: Readonly<Record<string, unknown>>,
  wrap: (expression: TemplateExpression, text: string) => string,
): string {
  return template.replace(EXPRESSION, (_, source: string) => {
    const parsed = parsedOrMissing(source);
    return wrap(parsed, escapeDelimiters(render(expressionValue(parsed, scope))));
  });
}

/**
 * [template] with every expression replaced by what it reads from [scope] — the same text twice
 * for the same scope (S-23). A text with no expression comes back as it is.
 *
 * @throws {TemplateValueMissingError} a path with no value, and no `default`
 */
export function interpolate(template: string, scope: Readonly<Record<string, unknown>>): string {
  return interpolateWith(template, scope, (_, text) => text);
}

/**
 * The pieces of [template] in order: the literal text, and each expression parsed — what a renderer
 * that is not plain text walks (the JSON body of a webhook, plan 37).
 *
 * @throws {TemplateValueMissingError} an expression that does not parse
 */
export function templatePieces(
  template: string,
): readonly ({ readonly text: string } | { readonly expression: TemplateExpression })[] {
  const pieces: ({ readonly text: string } | { readonly expression: TemplateExpression })[] = [];
  let at = 0;
  for (const match of template.matchAll(EXPRESSION)) {
    pieces.push({ text: template.slice(at, match.index) });
    pieces.push({ expression: parsedOrMissing(match[1] ?? '') });
    at = match.index + match[0].length;
  }
  pieces.push({ text: template.slice(at) });
  return pieces;
}
