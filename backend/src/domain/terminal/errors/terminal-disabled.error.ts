import { DomainError } from '@domain/shared';

/**
 * The terminal is off for this user — absent, or not in `terminal.users`, in the allowlist file
 * (plan 12, D-08). `403`: the terminal exists for other people on this installation, and the
 * exception the owner of the machine grants is per person, not global.
 */
export class TerminalDisabledError extends DomainError {
  readonly code = 'TERMINAL_DISABLED';
  readonly messageKey = 'terminal.error.disabled';

  constructor() {
    super('the terminal is not enabled for this user', {});
  }
}
