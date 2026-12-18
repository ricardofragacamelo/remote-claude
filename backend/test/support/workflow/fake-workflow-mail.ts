import type {
  DeliveryAttemptResult,
  WorkflowMail,
  WorkflowMailMessage,
} from '@application/workflow';

/** The address every user of a {@link FakeWorkflowMail} has, unless a test says another. */
export const OWNER_ADDRESS = 'owner@example.com';

/**
 * The mail of the workflows as a test drives it (plan 37, B-06): switched on or off, an address per
 * user, and the answers of the server in order — `accepted` once they run out. Every mail sent is
 * kept, with its `Message-ID`.
 */
export class FakeWorkflowMail implements WorkflowMail {
  on = true;
  readonly addresses = new Map<string, string | null>();
  readonly answers: (DeliveryAttemptResult | Error)[] = [];
  readonly sent: WorkflowMailMessage[] = [];
  private ids = 0;

  configured(): boolean {
    return this.on;
  }

  address(userId: string): Promise<string | null> {
    return Promise.resolve(
      this.addresses.has(userId) ? (this.addresses.get(userId) ?? null) : OWNER_ADDRESS,
    );
  }

  messageId(): string {
    this.ids += 1;
    return `<m-${String(this.ids)}@example.com>`;
  }

  send(message: WorkflowMailMessage): Promise<DeliveryAttemptResult> {
    this.sent.push(message);
    const answer = this.answers.shift() ?? { outcome: 'accepted' };
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  }
}
