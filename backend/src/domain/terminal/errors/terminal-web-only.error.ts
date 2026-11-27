import { DomainError } from '@domain/shared';

/**
 * The terminal only opens from the web — never the app, whatever `client.kind` declares
 * (plan 12, D-09). Proven by the connection carrying an `installId` or a token issued to a
 * client other than the web's, never by the client's own say-so.
 */
export class TerminalWebOnlyError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'terminal.error.webOnly';

  constructor() {
    super('the terminal only opens from the web client', {});
  }
}
