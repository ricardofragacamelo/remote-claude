import { addressDigest } from '@domain/mail';
import { isOwner, recipientOf } from '@domain/workflow';
import type { Clock } from '@domain/shared';
import type { DeliveryLedger, DeliveryOutcome } from '../delivery-ledger';
import type { RunDocumentText } from '../ports/run-exchange.port';
import type { WorkflowTrail } from '../ports/run-engine.port';
import type { ActionContext, ActionHandler, ActionOutcome } from '../ports/workflow-action.port';
import type { DeliveryKey } from '../ports/workflow-deliveries.port';
import type { WorkflowMail, WorkflowMailMessage } from '../ports/workflow-mail.port';
import { escapeMarkdown } from '../run-report.renderer';
import type { RunMarkdown } from '../run-markdown';
import { textField } from './action-fields';

/** What separates the parts of the body: the user's text, the run's, the footer. */
const RULE = '\n\n---\n\n';

const encoder = new TextEncoder();

/** The collaborators of {@link EmailSendAction}. */
export interface EmailSendTools {
  readonly mail: WorkflowMail;
  readonly ledger: DeliveryLedger;
  readonly runs: RunMarkdown;
  readonly text: RunDocumentText;
  readonly trail: WorkflowTrail;
  readonly clock: Clock;
}

/**
 * `email.send` (plan 37, B-06; proposal §6.5, §14): mails the owner of the workflow, and nobody else.
 *
 * 1. **Checked again before it sends** — the address may have changed since the activation (S-22): a
 *    mail switched off, an owner with no address, or a `to` that is no longer the owner fails the step
 *    with `deliveryFailed`, `refusedByPolicy`, and nothing is sent.
 * 2. **Rendered**: `subject` and `body` filled from the run; the body is Markdown — with
 *    `includeContent`, the run's own Markdown after it and attached as `.md` (D-08) —, closed by the
 *    footer the backend writes in the run's language (D-21): the one of the click, or of the
 *    activation, or `en`.
 * 3. **Delivered once** per run, batch, step, visit and channel, by the {@link DeliveryLedger}: written
 *    before the call, retried by the shared policy, resent once when it was left uncertain (D-16).
 * 4. **Said in the trail**, every one: the run, the destination as a digest, the size and the outcome
 *    — never the subject or the body (S-35).
 *
 * The output is the `messageId`. A failure is `deliveryFailed` with `channel: mail` and the outcome,
 * offering `retry` and `ignoreAndContinue` (D-17).
 */
export class EmailSendAction implements ActionHandler {
  readonly action = 'email.send';

  /** Its delivery is its own record: after a restart, the step is acted on again (D-16). */
  readonly redoAfterRestart = true;

  constructor(private readonly tools: EmailSendTools) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const { mail } = this.tools;
    const address = mail.configured() ? await mail.address(context.run.userId) : null;
    if (address === null || !isOwner(recipientOf(context.step), address)) {
      await this.said(context, null, 0, 'refusedByPolicy');
      return failure('refusedByPolicy');
    }
    const message = await this.compose(context, address);
    const key: DeliveryKey = {
      runId: context.run.id,
      item: context.item,
      step: context.step.name,
      visit: context.visit,
      channel: 'mail',
    };
    const outcome = await this.tools.ledger.deliver(
      key,
      () => mail.messageId(),
      (messageId) => mail.send({ ...message, messageId }),
    );
    await this.said(context, message, outcome.attempts, outcomeWord(outcome), address);
    return outcome.kind === 'delivered'
      ? { kind: 'succeeded', output: { messageId: outcome.reference } }
      : failure(outcome.outcome);
  }

  /** The mail of the step, before its `Message-ID`. */
  private async compose(
    context: ActionContext,
    to: string,
  ): Promise<Omit<WorkflowMailMessage, 'messageId'>> {
    const { run } = context;
    const language = this.tools.text.language(run.locale ?? null);
    const names = { workflow: run.workflowName, run: run.id };
    const subject = (textField(context, 'subject') ?? '').trim();
    const parts = [textField(context, 'body') ?? ''];
    const attachments: WorkflowMailMessage['attachments'][number][] = [];
    if (context.step.fields['includeContent'] === true) {
      const report = await this.tools.runs.of(run, language, this.tools.clock.now());
      parts.push(report);
      attachments.push({
        name: `run-${run.id}.md`,
        contentType: 'text/markdown; charset=utf-8',
        bytes: encoder.encode(report),
      });
    }
    parts.push(
      `_${this.tools.text.t(language, 'workflow.mail.footer', {
        workflow: escapeMarkdown(run.workflowName),
        run: escapeMarkdown(run.id),
      })}_`,
    );
    return {
      to,
      subject:
        subject === ''
          ? this.tools.text.t(language, 'workflow.mail.defaultSubject', names)
          : subject,
      markdown: parts.join(RULE),
      attachments,
    };
  }

  /** The delivery in the trail — the destination as a digest, never the mail (S-35). */
  private async said(
    context: ActionContext,
    message: Omit<WorkflowMailMessage, 'messageId'> | null,
    attempts: number,
    outcome: string,
    to: string | null = null,
  ): Promise<void> {
    await this.tools.trail.record({
      userId: context.run.userId,
      kind: 'workflow.delivered',
      subjectId: context.run.id,
      subjectLabel: context.run.workflowName,
      details: {
        channel: 'mail',
        step: context.step.name,
        visit: context.visit,
        to: to === null ? null : addressDigest(to),
        bytes: message === null ? 0 : sizeOf(message),
        attempts,
        outcome,
      },
      at: this.tools.clock.now(),
    });
  }
}

/** The word of a delivery in the trail: `accepted`, `already`, `resent`, or why it failed. */
function outcomeWord(outcome: DeliveryOutcome): string {
  if (outcome.kind === 'failed') {
    return outcome.outcome;
  }
  return outcome.how === 'sent' ? 'accepted' : outcome.how;
}

/** The size of a mail before it is rendered: the subject, the Markdown and the attachments. */
function sizeOf(message: Omit<WorkflowMailMessage, 'messageId'>): number {
  return (
    encoder.encode(message.subject).byteLength +
    encoder.encode(message.markdown).byteLength +
    message.attachments.reduce((sum, attachment) => sum + attachment.bytes.byteLength, 0)
  );
}

/** The step failed to deliver — `deliveryFailed`, the channel and the outcome in `params` (D-25). */
function failure(outcome: string): ActionOutcome {
  return {
    kind: 'failed',
    error: { kind: 'deliveryFailed', params: { channel: 'mail', outcome } },
  };
}
