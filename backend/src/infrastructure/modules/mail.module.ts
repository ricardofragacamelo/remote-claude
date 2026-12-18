import { Module } from '@nestjs/common';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  GetMailStatusUseCase,
  MAIL_BODY_RENDERER,
  MAIL_SENDER,
  MAIL_TEXT,
  SendTestMailUseCase,
  TEST_MAIL_INTERVAL_MS,
  USER_ADDRESS_BOOK,
} from '@application/mail';
import type { MailBodyRenderer, MailSender, MailText, UserAddressBook } from '@application/mail';
import { CLOCK, ID_GENERATOR, IntervalThrottle } from '@application/shared';
import { TestMailRateLimitedError } from '@domain/mail';
import type { Clock, IdGenerator } from '@domain/shared';
import { MailController } from '@adapter/inbound/http/mail/mail.controller';
import { SmtpMailSender, UnconfiguredMailSender } from '@adapter/outbound/mail/smtp-mail.adapter';
import { UnifiedMailBodyRenderer } from '@adapter/outbound/mail/unified-mail-body.renderer';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { MailAddressModule } from './mail-address.module';

/** Whether the mail can go out — the health report's `mail` (plan 37, B-07). */
export const MAIL_READINESS = Symbol('MailReadiness');

/** The limit of test mails — one per process, or two instances would each let one through. */
const TEST_MAIL_THROTTLE = Symbol('TestMailThrottle');

/**
 * The `mail` module (plan 37, ADR-031; docs/architecture/backend/03-modules.md#mail): the SMTP
 * sender, the body of a mail, the caller's status and the test mail.
 *
 * The sender is built at boot from the `restart` variables (D-27): no host is the sender that answers
 * `SERVICE_UNAVAILABLE`, and the boot goes on (S-11). `workflow` reaches this module through its port
 * `WorkflowMail` and nothing here imports `workflow`.
 */
@Module({
  imports: [AuditModule, AuthModule, MailAddressModule],
  controllers: [MailController],
  providers: [
    {
      provide: MAIL_SENDER,
      inject: [APP_CONFIG, LOGGER],
      useFactory: (config: AppConfig, logger: Logger) =>
        config.mail.smtp === null
          ? new UnconfiguredMailSender()
          : new SmtpMailSender(config.mail.smtp, logger),
    },
    { provide: MAIL_READINESS, useExisting: MAIL_SENDER },
    { provide: MAIL_BODY_RENDERER, useFactory: () => new UnifiedMailBodyRenderer() },
    { provide: MAIL_TEXT, useFactory: (): MailText => new DocumentTranslator() },
    {
      provide: TEST_MAIL_THROTTLE,
      useFactory: () =>
        new IntervalThrottle(
          TEST_MAIL_INTERVAL_MS,
          (retryAfterSeconds) => new TestMailRateLimitedError(retryAfterSeconds),
        ),
    },
    {
      provide: GetMailStatusUseCase,
      inject: [MAIL_SENDER, USER_ADDRESS_BOOK],
      useFactory: (sender: MailSender, book: UserAddressBook) =>
        new GetMailStatusUseCase(sender, book),
    },
    {
      provide: SendTestMailUseCase,
      inject: [
        MAIL_SENDER,
        USER_ADDRESS_BOOK,
        TEST_MAIL_THROTTLE,
        MAIL_BODY_RENDERER,
        MAIL_TEXT,
        RecordAuditEventUseCase,
        CLOCK,
        ID_GENERATOR,
      ],
      useFactory: (
        sender: MailSender,
        book: UserAddressBook,
        throttle: IntervalThrottle,
        renderer: MailBodyRenderer,
        text: MailText,
        trail: RecordAuditEventUseCase,
        clock: Clock,
        ids: IdGenerator,
      ) => new SendTestMailUseCase({ sender, book, throttle, renderer, text, trail, clock, ids }),
    },
  ],
  exports: [MAIL_SENDER, MAIL_READINESS, MAIL_BODY_RENDERER, MAIL_TEXT, MailAddressModule],
})
export class MailModule {}
