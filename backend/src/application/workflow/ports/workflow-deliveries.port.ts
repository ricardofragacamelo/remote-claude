/** Where a delivery goes (plan 37): the owner's mail, or a webhook of the allowlist (F2). */
export type DeliveryChannel = 'mail' | 'webhook';

/**
 * The key of a delivery (proposal §20): the run, the batch, the step, the visit and the channel. The
 * same step tried again after a restart has the same key and finds its delivery (S-28); a new visit
 * of it has another (S-29).
 */
export interface DeliveryKey {
  readonly runId: string;
  readonly item: number | null;
  readonly step: string;
  readonly visit: number;
  readonly channel: DeliveryChannel;
}

/** `sending` — written before the call; `sent` and `failed` — after it. */
export type DeliveryStatus = 'sending' | 'sent' | 'failed';

/** One delivery, as kept — no subject, no body, no address. */
export interface StoredDelivery {
  readonly id: string;
  readonly key: DeliveryKey;
  /** The `Message-ID` of a mail, the `Idempotency-Key` of a webhook — the same on a resend (D-16). */
  readonly reference: string;
  readonly status: DeliveryStatus;
  /** What the last attempt came to, once one did. */
  readonly outcome: string | null;
  readonly attempts: number;
  /** 0, or 1 once the uncertain delivery was sent again — never more (D-16). */
  readonly resendCount: number;
  /** The process that holds it. */
  readonly claimedBy: string;
  /**
   * What the destination answered, for a `sent` one that has to say it again — the status and body of
   * a webhook (D-39), so a step acted on again after a restart outputs it without calling again. A
   * mail has none.
   */
  readonly answer?: DeliveryAnswer | null;
}

/** The answer of a delivery, kept with it (D-39). */
export type DeliveryAnswer = Readonly<Record<string, unknown>>;

/** A delivery about to be written `sending`, before its call. */
export interface NewDelivery {
  readonly id: string;
  readonly key: DeliveryKey;
  readonly reference: string;
  readonly claimedBy: string;
  readonly at: Date;
}

/** How a delivery ended: `sent`, or `failed` with what it came to, after how many attempts. */
export interface DeliveryEnd {
  readonly status: 'sent' | 'failed';
  readonly outcome: string | null;
  readonly attempts: number;
  readonly at: Date;
  /** What the destination answered, when it is kept (D-39). */
  readonly answer?: DeliveryAnswer | null;
}

/**
 * The deliveries of the runs (plan 37, B-06), in `workflow_deliveries` — shared by `email.send` and,
 * in F2, `webhook.call`. Every change of state is one conditional statement: two processes never
 * both take the same delivery (S-31, S-127).
 */
export interface WorkflowDeliveries {
  /**
   * Writes [delivery] `sending`, or finds the one its key already has — `created` says which. The
   * unique key decides between two writers (S-31).
   */
  begin(
    delivery: NewDelivery,
  ): Promise<{ readonly created: boolean; readonly delivery: StoredDelivery }>;
  /** A `failed` delivery `sending` again, for a retry a person asked for; `false` when it was not failed. */
  reopen(id: string, claimedBy: string, at: Date): Promise<boolean>;
  /**
   * Takes the one resend of an uncertain delivery: `sending` with `resend_count` 0 becomes 1, held by
   * [claimedBy]. `false` when another process took it first, or it was resent already (S-127).
   */
  claimResend(id: string, claimedBy: string, at: Date): Promise<boolean>;
  /** The delivery ended — `sent`, or `failed` with what it came to. */
  finish(id: string, end: DeliveryEnd): Promise<void>;
  read(id: string): Promise<StoredDelivery | null>;
}

export const WORKFLOW_DELIVERIES = Symbol('WorkflowDeliveries');
