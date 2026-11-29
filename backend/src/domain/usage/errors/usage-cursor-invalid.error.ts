import { DomainError } from '@domain/shared';

/** A cursor this backend never handed out, or one of another query (plan 16, B-09) — `400`. */
export class UsageCursorInvalidError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'common.error.invalidInput';

  constructor() {
    super('the cursor is not one this query handed out', { field: 'cursor' });
  }
}
