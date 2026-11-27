import { DomainError } from '@domain/shared';

/**
 * The per-user or installation-wide ceiling of open terminals has been reached (plan 12, D-06).
 * `limit` rides in `params`, so the client can say which ceiling it was and how to free a slot.
 */
export class TerminalLimitReachedError extends DomainError {
  readonly code = 'TERMINAL_LIMIT_REACHED';
  readonly messageKey = 'terminal.error.limitReached';

  constructor(readonly limit: number) {
    super(`the limit of ${String(limit)} terminals has been reached`, { limit });
  }
}
