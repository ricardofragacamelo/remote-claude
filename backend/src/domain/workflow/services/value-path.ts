/**
 * The paths templates and conditions read (proposal §6.6, §6.7): names separated by dots, each with
 * an optional index — `steps.review.output.issues`, `questions[*].header`, `items[0]`.
 */

/** One step of a path: a field, an index, or every element of a list. */
export type PathSegment =
  | { readonly kind: 'field'; readonly name: string }
  | { readonly kind: 'index'; readonly index: number }
  | { readonly kind: 'every' };

/** A field name: a step's name has hyphens, a structured output's fields have underscores. */
const FIELD = /^[A-Za-z_$][A-Za-z0-9_$-]*$/;

/** A part between dots: a field, then any number of `[n]` or `[*]`. */
const PART = /^([A-Za-z_$][A-Za-z0-9_$-]*)((?:\[(?:\d+|\*)\])*)$/;

/** The segments of [text], or `null` when it is not a path. */
export function parsePath(text: string): readonly PathSegment[] | null {
  if (text === '') {
    return null;
  }

  const segments: PathSegment[] = [];
  for (const part of text.split('.')) {
    const match = PART.exec(part);
    if (match === null || !FIELD.test(match[1] ?? '')) {
      return null;
    }
    segments.push({ kind: 'field', name: match[1] ?? '' });
    for (const index of (match[2] ?? '').matchAll(/\[(\d+|\*)\]/g)) {
      segments.push(
        index[1] === '*' ? { kind: 'every' } : { kind: 'index', index: Number(index[1]) },
      );
    }
  }
  return segments;
}

/** The names of the field segments, in order — what a validation reads (`steps`, `review`, …). */
export function fieldNames(segments: readonly PathSegment[]): readonly string[] {
  return segments.flatMap((segment) => (segment.kind === 'field' ? [segment.name] : []));
}

function step(value: unknown, segment: PathSegment): unknown[] {
  if (segment.kind === 'field') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return [];
    }
    const record = value as Readonly<Record<string, unknown>>;
    return Object.hasOwn(record, segment.name) ? [record[segment.name]] : [];
  }

  if (!Array.isArray(value)) {
    return [];
  }

  if (segment.kind === 'every') {
    return [...(value as unknown[])];
  }

  return segment.index < value.length ? [value[segment.index]] : [];
}

/**
 * Every value [segments] reaches from [root]: one, none when the path is missing, several through a
 * `[*]`. A path that exists and holds `undefined` is missing.
 */
export function valuesAt(root: unknown, segments: readonly PathSegment[]): unknown[] {
  return segments
    .reduce<unknown[]>((values, segment) => values.flatMap((value) => step(value, segment)), [root])
    .filter((value) => value !== undefined);
}
