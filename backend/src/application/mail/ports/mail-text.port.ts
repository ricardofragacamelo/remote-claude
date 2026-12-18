/**
 * The words the backend writes in a mail — the test mail, the footer of a workflow's — from its own
 * catalogue, in a language of ours (plan 37, B-07, D-21).
 */
export interface MailText {
  /** The language of ours [acceptLanguage] prefers — `en` when none. */
  language(acceptLanguage: string | null): string;
  t(language: string, key: string, params?: Readonly<Record<string, string | number>>): string;
}

export const MAIL_TEXT = Symbol('MailText');
