import { DomainError } from '@domain/shared';

/**
 * A cursor of the backend's log that does not decode — malformed, or forged (plan 18, B-04) —
 * `400`.
 *
 * Only a cursor that cannot be read is refused. One of an earlier run of the backend decodes fine
 * and is a `reset`, never this: the buffer went with that run, and the reader starts again from the
 * oldest line kept.
 */
export class LogCursorInvalidError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'diagnostics.error.invalidCursor';

  constructor() {
    super('the log cursor does not decode', {});
  }
}
