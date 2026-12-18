import type { MailFailure, MailMessage } from '@domain/mail';

/**
 * What the server did with one mail: `accepted`, or why not — `refused` for a `5xx` (asking again
 * changes nothing), `unreachable`, `timeout` or `transient` (`4xx`) for what may pass (B-05, S-16).
 * `code` is the server's reply code, when it gave one.
 */
export type MailSendResult =
  | { readonly outcome: 'accepted' }
  | { readonly outcome: MailFailure; readonly code: number | null };

/**
 * Sends mail through the installation's SMTP server (plan 37, B-05, ADR-031) — the adapter is the
 * only place that knows SMTP. Always to one address, always `multipart/alternative`, with the
 * `Message-ID` its caller made, so a resend repeats it (D-16).
 */
export interface MailSender {
  /** Whether a server is set — configuration only; the password file is read on each send. */
  readonly configured: boolean;

  /**
   * A `Message-ID` on this server's domain, around [local] — unique when [local] is.
   */
  messageId(local: string): string;

  /**
   * One attempt: a mail over a ceiling is refused before a connection opens.
   *
   * @throws {import('@domain/mail').MailNotConfiguredError} no server, or its password does not read
   * @throws {MailTooLargeError} a part over its ceiling
   */
  send(message: MailMessage): Promise<MailSendResult>;
}

/** A mail over one of its ceilings (S-15) — never cut, never sent. */
export class MailTooLargeError extends Error {
  constructor(readonly part: string) {
    super(`the ${part} of the mail is over its ceiling`);
    this.name = 'MailTooLargeError';
  }
}

export const MAIL_SENDER = Symbol('MailSender');
