import type {
  AddressRecording,
  MailBody,
  MailBodyRenderer,
  MailSender,
  MailSendResult,
  UserAddress,
  UserAddressBook,
} from '@application/mail';
import type {
  DeliveryEnd,
  DeliveryKey,
  StoredDelivery,
  WorkflowDeliveries,
} from '@application/workflow';
import type { MailMessage } from '@domain/mail';

/**
 * The book of addresses over memory (plan 37, B-04), with the rule of the database: a recording older
 * than the one that wrote the row is `stale`. `writes` counts what would have been a statement.
 */
export class InMemoryUserAddressBook implements UserAddressBook {
  readonly rows = new Map<string, UserAddress>();
  writes = 0;

  record(userId: string, address: string, at: Date): Promise<AddressRecording> {
    this.writes += 1;
    const row = this.rows.get(userId);
    if (row !== undefined && row.lastSeenAt.getTime() > at.getTime()) {
      return Promise.resolve('stale');
    }
    this.rows.set(userId, {
      address,
      verifiedBy: 'identity-provider',
      firstSeenAt: row?.address === address ? row.firstSeenAt : at,
      lastSeenAt: at,
      lastTestAt: row?.lastTestAt ?? null,
    });
    return Promise.resolve('recorded');
  }

  current(userId: string): Promise<UserAddress | null> {
    return Promise.resolve(this.rows.get(userId) ?? null);
  }

  tested(userId: string, at: Date): Promise<void> {
    const row = this.rows.get(userId);
    if (row !== undefined) {
      this.rows.set(userId, { ...row, lastTestAt: at });
    }
    return Promise.resolve();
  }
}

/** A sender that keeps every mail and answers what the test queued — `accepted` once it runs out. */
export class RecordingMailSender implements MailSender {
  readonly sent: MailMessage[] = [];
  readonly answers: (MailSendResult | Error)[] = [];

  constructor(readonly configured = true) {}

  messageId(local: string): string {
    return `<${local}@example.com>`;
  }

  send(message: MailMessage): Promise<MailSendResult> {
    this.sent.push(message);
    const answer = this.answers.shift() ?? { outcome: 'accepted' };
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  }
}

/** A renderer that says what it was given — the HTML part wraps it, the text part is it. */
export class EchoMailBodyRenderer implements MailBodyRenderer {
  render(markdown: string): MailBody {
    return { html: `<p>${markdown}</p>`, text: markdown };
  }
}

/**
 * The deliveries over memory (plan 37, B-06), each move conditional on the state it leaves — as the
 * statements of the database are.
 */
export class InMemoryWorkflowDeliveries implements WorkflowDeliveries {
  readonly rows = new Map<string, StoredDelivery>();

  begin(delivery: {
    readonly id: string;
    readonly key: DeliveryKey;
    readonly reference: string;
    readonly claimedBy: string;
  }): Promise<{ readonly created: boolean; readonly delivery: StoredDelivery }> {
    const found = [...this.rows.values()].find((row) => sameKey(row.key, delivery.key));
    if (found !== undefined) {
      return Promise.resolve({ created: false, delivery: found });
    }
    const row: StoredDelivery = {
      id: delivery.id,
      key: delivery.key,
      reference: delivery.reference,
      status: 'sending',
      outcome: null,
      attempts: 0,
      resendCount: 0,
      claimedBy: delivery.claimedBy,
    };
    this.rows.set(row.id, row);
    return Promise.resolve({ created: true, delivery: row });
  }

  reopen(id: string, claimedBy: string): Promise<boolean> {
    return this.move(id, (row) => row.status === 'failed', {
      status: 'sending',
      outcome: null,
      resendCount: 0,
      claimedBy,
    });
  }

  claimResend(id: string, claimedBy: string): Promise<boolean> {
    return this.move(id, (row) => row.status === 'sending' && row.resendCount === 0, {
      resendCount: 1,
      claimedBy,
    });
  }

  finish(id: string, end: DeliveryEnd): Promise<void> {
    const row = this.rows.get(id) as StoredDelivery;
    this.rows.set(id, {
      ...row,
      status: end.status,
      outcome: end.outcome,
      attempts: Math.max(row.attempts, end.attempts),
      ...(end.answer === undefined ? {} : { answer: end.answer }),
    });
    return Promise.resolve();
  }

  read(id: string): Promise<StoredDelivery | null> {
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  /** Leaves the delivery of [key] as a process that stopped would have: `sending`, held by another. */
  leftSending(key: DeliveryKey, reference: string, resendCount = 0): StoredDelivery {
    const row: StoredDelivery = {
      id: `left-${String(this.rows.size + 1)}`,
      key,
      reference,
      status: 'sending',
      outcome: null,
      attempts: 1,
      resendCount,
      claimedBy: 'a-process-that-stopped',
    };
    this.rows.set(row.id, row);
    return row;
  }

  private move(
    id: string,
    when: (row: StoredDelivery) => boolean,
    change: Partial<StoredDelivery>,
  ): Promise<boolean> {
    const row = this.rows.get(id);
    if (row === undefined || !when(row)) {
      return Promise.resolve(false);
    }
    this.rows.set(id, { ...row, ...change });
    return Promise.resolve(true);
  }
}

function sameKey(a: DeliveryKey, b: DeliveryKey): boolean {
  return (
    a.runId === b.runId &&
    a.item === b.item &&
    a.step === b.step &&
    a.visit === b.visit &&
    a.channel === b.channel
  );
}
