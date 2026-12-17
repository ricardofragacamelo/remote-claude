import { isRecord } from '@domain/shared';
import type { WorkflowCheckResult } from '../validate-workflow';

/** The longest `description` the format takes; a longer one is cut (plan 41, D-12, S-84). */
export const DESCRIPTION_MAX = 500;

type Raw = Readonly<Record<string, unknown>>;

/** [value] as one text, its maps in the order of their keys: what is equal reads equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, part: unknown) =>
    isRecord(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part,
  );
}

/** The keys whose values are not the same in [a] and [b]. */
function differing(a: Raw, b: Raw): readonly string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => canonical(a[key]) !== canonical(b[key]),
  );
}

/**
 * What [proposed] changes of [original] besides the `description` (plan 41, B-03, S-12): the fields of
 * the top, and the steps by their name. Empty when it only describes — the order of the keys and the
 * way they are written are no change, as the text kept is the person's.
 */
export function changedBesidesDescription(original: Raw, proposed: Raw): readonly string[] {
  return differing(original, proposed)
    .filter((key) => key !== 'description')
    .flatMap((key) => {
      const [before, after] = [original[key], proposed[key]];
      return key === 'steps' && isRecord(before) && isRecord(after)
        ? differing(before, after).map((step) => `steps.${step}`)
        : [key];
    });
}

/**
 * [text] with [description] at its top and nothing else touched (plan 41, B-15; S-85, S-87): the lines
 * of the one it has, or a line right after `name`. `null` when the text is not laid out in lines — a
 * map written in one —, and the caller keeps what the assistant wrote.
 */
export function withDescription(
  text: string,
  span: WorkflowCheckResult['span'],
  description: string,
): string | null {
  const own = span?.(['description']) ?? null;
  const name = span?.(['name']) ?? null;
  if (span === null || (own === null && name === null)) {
    return null;
  }
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(newline);
  // A JSON string is a double-quoted YAML one.
  const line = `description: ${JSON.stringify(description)}`;
  if (own !== null) {
    lines.splice(own.start - 1, own.end - own.start + 1, line);
  } else {
    lines.splice((name as { readonly end: number }).end, 0, line);
  }
  return lines.join(newline);
}

/** [description] within the ceiling of the format, never in the middle of a character. */
export function cutDescription(description: string): string {
  return [...description.trim()].slice(0, DESCRIPTION_MAX).join('');
}
