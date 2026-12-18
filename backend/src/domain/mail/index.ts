/** Public surface of the `mail` domain (plan 37): one mail, its ceilings, and its errors. */
export {
  addressDigest,
  MAIL_LIMITS,
  mailOversize,
  mailSize,
  plainSubject,
  sameAddress,
} from './services/mail-message';
export type { MailAttachment, MailMessage, MailOversize } from './services/mail-message';
export { MailNoAddressError } from './errors/mail-no-address.error';
export { MailNotConfiguredError } from './errors/mail-not-configured.error';
export { MAIL_FAILURES, MailSendFailedError } from './errors/mail-send-failed.error';
export type { MailFailure } from './errors/mail-send-failed.error';
export { TestMailRateLimitedError } from './errors/test-mail-rate-limited.error';
