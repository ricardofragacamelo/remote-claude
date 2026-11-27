import { DomainError } from '@domain/shared';

/**
 * A reattach from another connection took this terminal over. `423`: the resource exists, and is
 * momentarily locked to whoever holds it now — `terminal.input` from here is refused until this
 * connection reattaches itself.
 */
export class TerminalLockedError extends DomainError {
  readonly code = 'TERMINAL_LOCKED';
  readonly messageKey = 'terminal.error.locked';

  constructor() {
    super('this terminal is attached from another connection', {});
  }
}
