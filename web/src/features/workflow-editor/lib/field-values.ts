import type { WorkflowActionField } from '@remote-claude/contracts';

/** What is wrong with a value of a field, before it reaches the text (plan 36, S-74). */
export type FieldProblem = 'required' | 'duration' | 'number' | 'ceiling';

/** The readable duration of the format (`#/$defs/duration`): `30s`, `5m`, `2h`, `1h30m`. */
const DURATION = /^(?=.{2,32}$)(?:[0-9]+d)?(?:[0-9]+h)?(?:[0-9]+m)?(?:[0-9]+s)?$/;

/**
 * What the form says of a value before writing it (plan 36, B-15; S-74): a required field left
 * empty, a duration that is not one (`10x`), a number that is not a whole one, or past the ceiling of
 * the installation. `null` when the value may go to the text.
 */
export function fieldProblem(field: WorkflowActionField, value: unknown): FieldProblem | null {
  if (value === '' || value === undefined || value === null) {
    return field.required ? 'required' : null;
  }
  if (field.type === 'duration' && !DURATION.test(String(value))) {
    return 'duration';
  }
  return field.type === 'number' ? numberProblem(field, value) : null;
}

/** A number of the form: whole, not negative, and at most the ceiling the catalogue gives. */
function numberProblem(field: WorkflowActionField, value: unknown): FieldProblem | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return 'number';
  }
  return field.max !== null && value > field.max ? 'ceiling' : null;
}
