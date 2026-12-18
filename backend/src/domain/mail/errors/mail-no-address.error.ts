import { DomainError } from '@domain/shared';

/**
 * The user has no address yet: the backend has not seen a token of theirs with a verified `email`
 * since it began keeping one (plan 37, D-07, S-39).
 *
 * `409`: a state of the user, not a failure of the mail server — the next login resolves it.
 */
export class MailNoAddressError extends DomainError {
  readonly code = 'MAIL_NO_ADDRESS';
  readonly messageKey = 'mail.error.noAddress';

  constructor() {
    super('the user has no verified address recorded yet');
  }
}
