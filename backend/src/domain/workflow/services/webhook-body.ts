import { expressionValue, renderValue, templatePieces } from './template';
import type { TemplateExpression } from './template';

/**
 * The `body` of a `webhook.call` (plan 37, B-10, D-40): a template that yields JSON. An expression
 * between quotes is text — its value escaped, so nothing it says closes the string or adds a key; an
 * expression outside quotes is a JSON value — the value itself, written as JSON. So the body a run
 * renders is JSON whenever the template passed {@link bodyYieldsJson} when it was saved.
 */

const EXPRESSION = /\{\{[\s\S]*?\}\}/;

/** Whether the text after [text] is inside a JSON string, starting [inString]. */
function insideStringAfter(text: string, inString: boolean): boolean {
  let inside = inString;
  let escaped = false;
  for (const character of text) {
    if (escaped) {
      escaped = false;
    } else if (inside && character === '\\') {
      escaped = true;
    } else if (character === '"') {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Whether [template] yields JSON whatever its expressions read (S-60): each one between quotes taken
 * as an empty text, each one outside as a number — what the rendering guarantees of any value.
 */
export function bodyYieldsJson(template: string): boolean {
  const parts = template.split(new RegExp(EXPRESSION.source, 'g'));
  let inString = false;
  let probe = '';
  for (const [index, part] of parts.entries()) {
    if (index > 0) {
      probe += inString ? '' : '0';
    }
    probe += part;
    inString = insideStringAfter(part, inString);
  }
  try {
    JSON.parse(probe);
    return true;
  } catch {
    // Not swallowed: "does not parse" is the whole answer.
    return false;
  }
}

/** The JSON of a value outside quotes — as it is, when the author already wrote it with `| json`. */
function jsonValue(expression: TemplateExpression, value: unknown): string {
  const last = expression.filters.at(-1)?.name;
  return last === 'json' ? renderValue(value) : JSON.stringify(value);
}

/**
 * [template] rendered from [scope] as the request body (D-40): between quotes, the value as escaped
 * text; outside, the value as JSON.
 *
 * @throws {import('./template').TemplateValueMissingError} a path with no value, and no `default`
 */
export function renderJsonBody(template: string, scope: Readonly<Record<string, unknown>>): string {
  let inString = false;
  let body = '';
  for (const piece of templatePieces(template)) {
    if ('text' in piece) {
      body += piece.text;
      inString = insideStringAfter(piece.text, inString);
      continue;
    }
    const value = expressionValue(piece.expression, scope);
    body += inString
      ? JSON.stringify(renderValue(value)).slice(1, -1)
      : jsonValue(piece.expression, value);
  }
  return body;
}
