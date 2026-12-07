import { isRecord } from '@domain/shared';
import { fieldNames, parsePath, valuesAt } from './value-path';

/**
 * Conditions of a workflow (proposal §6.7; plan 32, B-08): a map of path → operator, every entry true
 * together, with `all`, `any` and `not`. Used by `trigger.where`, `next[].when` and `repeat.until`.
 */

/** A condition as the text writes it — already checked by the schema. */
export type Condition = Readonly<Record<string, unknown>>;

/** A pattern engine with linear time (D-06): the domain never knows which one. */
export interface PatternMatcher {
  /** Whether [pattern] is one the engine accepts. */
  accepts(pattern: string): boolean;
  /** Whether [text] has a match of [pattern]. A pattern it does not accept matches nothing. */
  test(pattern: string, text: string): boolean;
}

/** Why a comparison was false without being a "no": the path is missing, or the types do not compare. */
export interface ConditionNote {
  readonly path: string;
  readonly operator: string;
  readonly reason: 'missing' | 'typeMismatch';
}

/** The outcome of a condition, and the comparisons that were false for a reason worth logging. */
export interface ConditionOutcome {
  readonly value: boolean;
  readonly notes: readonly ConditionNote[];
}

/** The keys that combine conditions rather than name a path. */
export const COMBINATORS = ['all', 'any', 'not'] as const;

/** The longest `matches` pattern (D-06). */
export const PATTERN_MAX_LENGTH = 512;

type Comparison = (value: unknown, operand: unknown, matcher: PatternMatcher) => boolean | null;

function deepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** Each operator: `true`/`false`, or `null` when the value is not of a type it compares. */
const COMPARISONS: Readonly<Record<string, Comparison>> = {
  equals: (value, operand) => deepEqual(value, operand),
  notEquals: (value, operand) => !deepEqual(value, operand),
  in: (value, operand) =>
    Array.isArray(operand) && operand.some((entry: unknown) => deepEqual(entry, value)),
  contains: (value, operand) => {
    if (typeof value === 'string') {
      return value.includes(String(operand));
    }
    return Array.isArray(value) ? value.some((entry: unknown) => deepEqual(entry, operand)) : null;
  },
  startsWith: (value, operand) =>
    typeof value === 'string' ? value.startsWith(String(operand)) : null,
  matches: (value, operand, matcher) =>
    typeof value === 'string' ? matcher.test(String(operand), value) : null,
  lessThan: (value, operand) =>
    typeof value === 'number' && typeof operand === 'number' ? value < operand : null,
  greaterThan: (value, operand) =>
    typeof value === 'number' && typeof operand === 'number' ? value > operand : null,
};

function isEmpty(value: unknown): boolean {
  if (value === null || value === '') {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return isRecord(value) && Object.keys(value).length === 0;
}

function compare(
  path: string,
  operatorSpec: unknown,
  scope: unknown,
  matcher: PatternMatcher,
  notes: ConditionNote[],
): boolean {
  const [operator, operand] = Object.entries(isRecord(operatorSpec) ? operatorSpec : {})[0] ?? [
    'equals',
    undefined,
  ];
  const segments = parsePath(path);
  const values = segments === null ? [] : valuesAt(scope, segments);

  if (operator === 'exists') {
    return (values.some((value) => value !== null) ? true : false) === operand;
  }
  if (operator === 'isEmpty') {
    return (values.length === 0 || values.every(isEmpty)) === operand;
  }
  if (values.length === 0) {
    notes.push({ path, operator, reason: 'missing' });
    return false;
  }

  const comparison = COMPARISONS[operator];
  const outcomes = values.map((value) => comparison?.(value, operand, matcher) ?? null);
  if (outcomes.every((outcome) => outcome === null)) {
    notes.push({ path, operator, reason: 'typeMismatch' });
    return false;
  }
  return outcomes.some((outcome) => outcome === true);
}

function evaluateInto(
  condition: Condition,
  scope: unknown,
  matcher: PatternMatcher,
  notes: ConditionNote[],
): boolean {
  return Object.entries(condition).every(([key, spec]) => {
    if (key === 'all') {
      return (spec as Condition[]).every((part) => evaluateInto(part, scope, matcher, notes));
    }
    if (key === 'any') {
      return (spec as Condition[]).some((part) => evaluateInto(part, scope, matcher, notes));
    }
    if (key === 'not') {
      return !evaluateInto(spec as Condition, scope, matcher, notes);
    }
    return compare(key, spec, scope, matcher, notes);
  });
}

/**
 * Whether [condition] holds over [scope]. A missing path and a comparison between types that do not
 * compare are false and come back as notes for the log — never an exception (S-28).
 */
export function evaluateCondition(
  condition: Condition,
  scope: unknown,
  matcher: PatternMatcher,
): ConditionOutcome {
  const notes: ConditionNote[] = [];
  return { value: evaluateInto(condition, scope, matcher, notes), notes };
}

/** One comparison of a condition: the path it reads, its operator and operand. */
export interface ConditionComparison {
  readonly path: string;
  readonly names: readonly string[] | null;
  readonly operator: string;
  readonly operand: unknown;
}

/** Every comparison of [condition], however deep — what a validation checks. */
export function comparisonsOf(condition: Condition): readonly ConditionComparison[] {
  return Object.entries(condition).flatMap(([key, spec]): ConditionComparison[] => {
    if (key === 'all' || key === 'any') {
      return (spec as Condition[]).flatMap(comparisonsOf);
    }
    if (key === 'not') {
      return [...comparisonsOf(spec as Condition)];
    }
    const [operator, operand] = Object.entries(isRecord(spec) ? spec : {})[0] ?? ['', undefined];
    const segments = parsePath(key);
    return [
      { path: key, names: segments === null ? null : fieldNames(segments), operator, operand },
    ];
  });
}
