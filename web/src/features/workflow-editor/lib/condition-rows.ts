/** The operators of a condition (proposal §6.7), as the editor of a branch offers them. */
export const OPERATORS = [
  'equals',
  'notEquals',
  'in',
  'contains',
  'startsWith',
  'matches',
  'lessThan',
  'greaterThan',
  'exists',
  'isEmpty',
] as const;

export type Operator = (typeof OPERATORS)[number];

/** One comparison of a condition: a path, an operator, a value as written. */
export interface ConditionRow {
  readonly path: string;
  readonly operator: Operator;
  readonly value: string;
}

/** A condition as the editor holds it: its comparisons, how they join, and whether it is negated. */
export interface ConditionDraft {
  readonly rows: readonly ConditionRow[];
  readonly join: 'all' | 'any';
  readonly negated: boolean;
}

type Condition = Readonly<Record<string, unknown>>;

function rowOf(condition: Condition): ConditionRow {
  const [path = '', spec] = Object.entries(condition)[0] ?? [];
  const [operator, operand] = Object.entries(
    typeof spec === 'object' && spec !== null ? (spec as Condition) : {},
  )[0] ?? ['equals', ''];
  return {
    path,
    operator: (OPERATORS as readonly string[]).includes(operator)
      ? (operator as Operator)
      : 'equals',
    value: typeof operand === 'string' ? operand : JSON.stringify(operand),
  };
}

/** A `when` of the text as rows the editor shows — one comparison when it is not a list (S-78). */
export function draftOf(when: Condition | null): ConditionDraft {
  if (when === null) {
    return { rows: [{ path: '', operator: 'equals', value: '' }], join: 'all', negated: false };
  }
  if ('not' in when) {
    return { ...draftOf(when['not'] as Condition), negated: true };
  }
  for (const join of ['all', 'any'] as const) {
    const list = when[join];
    if (Array.isArray(list)) {
      return { rows: (list as Condition[]).map(rowOf), join, negated: false };
    }
  }
  return { rows: [rowOf(when)], join: 'all', negated: false };
}

/** A value as written: a number, `true`, a list in JSON — or the text itself. */
function operand(row: ConditionRow): unknown {
  if (row.operator === 'exists' || row.operator === 'isEmpty') {
    return row.value !== 'false';
  }
  try {
    return JSON.parse(row.value) as unknown;
  } catch {
    return row.value;
  }
}

/** The `when` the rows say, as the text writes it. */
export function whenOf(draft: ConditionDraft): Condition {
  const comparisons = draft.rows
    .filter((row) => row.path.trim() !== '')
    .map((row) => ({ [row.path.trim()]: { [row.operator]: operand(row) } }));
  const joined =
    comparisons.length === 1 ? (comparisons[0] as Condition) : { [draft.join]: comparisons };
  return draft.negated ? { not: joined } : joined;
}
