import type { RecordAuditEventUseCase } from '@application/audit';
import type { IntervalThrottle } from '@application/shared';
import type { UserId } from '@domain/auth';
import {
  addressDigest,
  MailNoAddressError,
  MailNotConfiguredError,
  MailSendFailedError,
} from '@domain/mail';
import type { Clock, IdGenerator } from '@domain/shared';
import type { MailBodyRenderer } from './ports/mail-body-renderer.port';
import type { MailSender } from './ports/mail-sender.port';
import type { MailText } from './ports/mail-text.port';
import type { UserAddressBook } from './ports/user-address-book.port';

/** One test mail every thirty seconds per user (plan 37, B-07). */
export const TEST_MAIL_INTERVAL_MS = 30_000;

/** Who asks, and in which language the mail is written. */
export interface SendTestMailCommand {
  readonly userId: UserId;
  readonly acceptLanguage: string | null;
}

/** What the server did with the mail. */
export interface MailSent {
  readonly at: Date;
}

/** The collaborators of {@link SendTestMailUseCase}. */
export interface TestMailTools {
  readonly sender: MailSender;
  readonly book: UserAddressBook;
  readonly throttle: IntervalThrottle;
  readonly renderer: MailBodyRenderer;
  readonly text: MailText;
  readonly trail: RecordAuditEventUseCase;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/**
 * "Does my mail arrive?" — answered by sending one, to the caller and nobody else (plan 37, B-07).
 * In this order, each refusal before anything costs more:
 *
 * 1. **no server** → `503`, before the address is even read (S-39);
 * 2. **no address** → `409 MAIL_NO_ADDRESS`: the next login records it (S-39);
 * 3. **the limit** → `429`, taken only here, so a `409` costs no slot (S-38);
 * 4. **one attempt, awaited** — the person is waiting for it; the trail gets `mail.testSent` with the
 *    outcome and the address as a digest, never the address.
 *
 * Only a mail the server took answers; any other outcome is `503` with the word of what happened.
 */
export class SendTestMailUseCase {
  constructor(private readonly tools: TestMailTools) {}

  /**
   * @throws {MailNotConfiguredError} @throws {MailNoAddressError}
   * @throws {import('@domain/mail').TestMailRateLimitedError} @throws {MailSendFailedError}
   */
  async execute(command: SendTestMailCommand): Promise<MailSent> {
    const { sender, book, throttle, renderer, text, clock } = this.tools;
    if (!sender.configured) {
      throw new MailNotConfiguredError();
    }
    const current = await book.current(command.userId.value);
    if (current === null) {
      throw new MailNoAddressError();
    }
    const at = clock.now();
    throttle.take(command.userId.value, at);

    const language = text.language(command.acceptLanguage);
    const body = renderer.render(text.t(language, 'mail.test.body'));
    const result = await sender.send({
      to: current.address,
      messageId: sender.messageId(this.tools.ids.next()),
      subject: text.t(language, 'mail.test.subject'),
      text: body.text,
      html: body.html,
      attachments: [],
    });

    await this.tools.trail.execute({
      userId: command.userId,
      kind: 'mail.testSent',
      subjectId: command.userId.value,
      subjectLabel: addressDigest(current.address),
      details: { outcome: result.outcome },
      at,
    });
    if (result.outcome !== 'accepted') {
      throw new MailSendFailedError(result.outcome);
    }
    await book.tested(command.userId.value, at);
    return { at };
  }
}
