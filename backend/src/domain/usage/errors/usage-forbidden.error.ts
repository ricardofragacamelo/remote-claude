import { DomainError } from '@domain/shared';

/** The usage of a session, a conversation or a budget of somebody else (plan 16, S-41, S-96) — `403`. */
export class UsageForbiddenError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'usage.error.forbidden';

  constructor(readonly subject: string) {
    super(`the usage of ${subject} belongs to somebody else`);
  }
}
