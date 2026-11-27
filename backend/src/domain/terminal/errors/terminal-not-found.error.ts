import { DomainError } from '@domain/shared';

/**
 * No terminal answers this id — gone, or never this caller's. The two answer alike: a terminal
 * of somebody else is not reachable, and saying "not yours" would confirm it exists.
 */
export class TerminalNotFoundError extends DomainError {
  readonly code = 'TERMINAL_NOT_FOUND';
  readonly messageKey = 'terminal.error.notFound';

  constructor() {
    super('that terminal does not exist', {});
  }
}
