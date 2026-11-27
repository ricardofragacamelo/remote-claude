import { DomainError } from '@domain/shared';

/** A terminal identifier that is not a ULID. Caught before anything reaches the registry. */
export class InvalidTerminalIdError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'terminal.error.invalidTerminalId';

  constructor(raw: string) {
    super(`"${raw}" is not a valid terminal id`, { terminalId: raw });
  }
}
