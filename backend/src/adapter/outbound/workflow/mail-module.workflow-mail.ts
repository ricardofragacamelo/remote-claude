import type { MailBodyRenderer, MailSender, UserAddressBook } from '@application/mail';
import { MailTooLargeError } from '@application/mail';
import type {
  DeliveryAttemptResult,
  WorkflowMail,
  WorkflowMailMessage,
} from '@application/workflow';
import { MailNotConfiguredError } from '@domain/mail';
import type { IdGenerator } from '@domain/shared';

/** The outcomes of the server a second attempt may change (S-16). */
const RETRYABLE: ReadonlySet<string> = new Set(['unreachable', 'timeout', 'transient']);

/**
 * The port `WorkflowMail` of `workflow` over the use cases and ports of `mail` (plan 37, B-06;
 * docs/architecture/backend/03-modules.md#mail) — the one place the two meet, so `mail` never imports
 * `workflow`. Renders the Markdown into the sanitised HTML and the plain text (D-08), and says each
 * attempt as the ledger reads it:
 *
 * - `accepted`;
 * - `refused` (a `5xx`, TLS or a login refused, a part over its ceiling) — not tried again;
 * - `unreachable` and `timeout` — tried again; `transient` (a `4xx`) is tried again, and said
 *   `unreachable` when the attempts end: the server could not take it now (D-29);
 * - `refusedByPolicy` — the password stopped reading since the step was checked: the mail is off.
 */
export class MailModuleWorkflowMail implements WorkflowMail {
  constructor(
    private readonly sender: MailSender,
    private readonly renderer: MailBodyRenderer,
    private readonly book: UserAddressBook,
    private readonly ids: IdGenerator,
  ) {}

  configured(): boolean {
    return this.sender.configured;
  }

  async address(userId: string): Promise<string | null> {
    return (await this.book.current(userId))?.address ?? null;
  }

  messageId(): string {
    return this.sender.messageId(this.ids.next());
  }

  async send(message: WorkflowMailMessage): Promise<DeliveryAttemptResult> {
    const body = this.renderer.render(message.markdown);
    try {
      const result = await this.sender.send({
        to: message.to,
        messageId: message.messageId,
        subject: message.subject,
        text: body.text,
        html: body.html,
        attachments: message.attachments,
      });
      if (result.outcome === 'accepted') {
        return result;
      }
      return {
        outcome: result.outcome === 'transient' ? 'unreachable' : result.outcome,
        retryable: RETRYABLE.has(result.outcome),
      };
    } catch (error) {
      if (error instanceof MailTooLargeError) {
        return { outcome: 'refused', retryable: false };
      }
      if (error instanceof MailNotConfiguredError) {
        return { outcome: 'refusedByPolicy', retryable: false };
      }
      throw error;
    }
  }
}
