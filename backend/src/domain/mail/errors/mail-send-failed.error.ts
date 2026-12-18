import { DomainError } from '@domain/shared';

/** What the mail server did with a mail it did not take (plan 37, B-05). */
export const MAIL_FAILURES = ['refused', 'unreachable', 'timeout', 'transient'] as const;

export type MailFailure = (typeof MAIL_FAILURES)[number];

/**
 * The mail server did not take the test mail (plan 37, B-07, D-30): `503`, a dependency that is not
 * there for this request — the same class as {@link import('./mail-not-configured.error').MailNotConfiguredError},
 * with the word of what happened in `params.outcome`, so the screen can tell a refusal from a server
 * that did not answer.
 */
export class MailSendFailedError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';
  readonly messageKey = 'mail.error.sendFailed';

  constructor(readonly outcome: MailFailure) {
    super(`the mail server did not take the test mail: ${outcome}`, { outcome });
  }
}
