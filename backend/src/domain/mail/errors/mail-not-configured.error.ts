import { DomainError } from '@domain/shared';

/**
 * No mail can leave this server: no SMTP server is set, or its password file is missing or does not
 * read (plan 37, B-05, S-11, S-13).
 *
 * `503`, the same design as the push credential's: the cause is the machine, not the request, and the
 * boot does not stop over it ([ADR-031](../../../../../docs/architecture/shared/00-decisions.md)). The
 * `Retry-After` the catalogue puts on every `503` comes with it.
 */
export class MailNotConfiguredError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';
  readonly messageKey = 'mail.error.notConfigured';

  constructor() {
    super('no mail server is configured, or its password file does not read');
  }
}
