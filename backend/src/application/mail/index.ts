/** Public surface of the `mail` use cases (plan 37, ADR-031). */
export { GetMailStatusUseCase } from './mail-status.use-case';
export type { MailStatus } from './mail-status.use-case';
export { SendTestMailUseCase, TEST_MAIL_INTERVAL_MS } from './send-test-mail.use-case';
export type { MailSent, SendTestMailCommand, TestMailTools } from './send-test-mail.use-case';
export { VerifiedAddressRecorder } from './verified-address-recorder';
export type { MailBody, MailBodyRenderer } from './ports/mail-body-renderer.port';
export { MAIL_BODY_RENDERER } from './ports/mail-body-renderer.port';
export type { MailSender, MailSendResult } from './ports/mail-sender.port';
export { MAIL_SENDER, MailTooLargeError } from './ports/mail-sender.port';
export type { MailText } from './ports/mail-text.port';
export { MAIL_TEXT } from './ports/mail-text.port';
export type {
  AddressRecording,
  UserAddress,
  UserAddressBook,
} from './ports/user-address-book.port';
export { USER_ADDRESS_BOOK } from './ports/user-address-book.port';
