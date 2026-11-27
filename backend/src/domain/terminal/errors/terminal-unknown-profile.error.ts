import { DomainError } from '@domain/shared';

/** `terminal.open` named a `profile` that is none of this user's — detected or custom. */
export class TerminalUnknownProfileError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'terminal.error.unknownProfile';

  constructor(readonly profile: string) {
    super(`"${profile}" is not one of this user's shell profiles`, {});
  }
}
