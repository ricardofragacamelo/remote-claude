import type { IdGenerator } from '@domain/shared';
import { DELIVERY_RETRY, retryDelayMs } from '@application/shared';
import type { RetryPolicy } from '@application/shared';
import type {
  DeliveryAnswer,
  DeliveryKey,
  StoredDelivery,
  WorkflowDeliveries,
} from './ports/workflow-deliveries.port';

/**
 * What one attempt of a delivery came to: taken, or why not — and whether trying again may change
 * it (an unreachable server, a time-out) or not (a refusal). `retryAfterMs` is the server's word on
 * when, when it said one.
 */
export type DeliveryAttemptResult =
  | {
      readonly outcome: 'accepted';
      /** What the destination answered, kept with the delivery — a webhook's (D-39). */
      readonly answer?: DeliveryAnswer;
    }
  | {
      readonly outcome: string;
      readonly retryable: boolean;
      readonly retryAfterMs?: number | null;
      /** What the outcome carries beyond its word — the HTTP status of a webhook's answer (F2). */
      readonly params?: Readonly<Record<string, string | number>>;
    };

/** What a delivery came to, as the step says it. */
export type DeliveryOutcome =
  | {
      readonly kind: 'delivered';
      readonly reference: string;
      /** `sent` now; `already` — a delivery of this key was sent before (S-28); `resent` (D-16). */
      readonly how: 'sent' | 'already' | 'resent';
      readonly attempts: number;
      /** What the destination answered — kept, so `already` says it too (D-39); `null` for a mail. */
      readonly answer: DeliveryAnswer | null;
    }
  | {
      readonly kind: 'failed';
      readonly reference: string;
      readonly outcome: string;
      readonly attempts: number;
      readonly params?: Readonly<Record<string, string | number>>;
    };

/** Sends one attempt, carrying [reference] — the `Message-ID` or the `Idempotency-Key`. */
export type DeliveryAttempt = (reference: string) => Promise<DeliveryAttemptResult>;

/** The collaborators of a ledger. */
export interface DeliveryLedgerTools {
  readonly store: WorkflowDeliveries;
  readonly ids: IdGenerator;
  readonly now: () => Date;
  /** Waits [ms] — the scheduler's, so a test moves time itself. */
  readonly sleep: (ms: number) => Promise<void>;
  /** This process — what a row it holds names, so another process knows it is not its own. */
  readonly instance: string;
  readonly policy?: RetryPolicy;
  readonly random?: () => number;
}

/**
 * Delivers once per key (plan 37, B-06, D-16) — the rules of `email.send` and, in F2, `webhook.call`:
 *
 * - **written before the call**: `sending`, with the reference the call carries; `sent` or `failed`
 *   after. The same key a second time finds it: `sent` is answered as it was, never sent again (S-28);
 *   `failed` is sent again only because a person asked for a retry (S-33);
 * - **one in flight per key in a process**: two transitions of the same step at once join the same
 *   delivery (S-31); across processes the unique key decides;
 * - **the uncertain one is resent once**: a row left `sending` by a process that is gone is sent again
 *   with the **same** reference, by the one process that wins `resend_count` 0 → 1 (S-30, S-127); if
 *   that resend fails or is left uncertain again, the delivery is `failed` with `unknown` — never a
 *   second resend (S-126);
 * - **retries by the shared policy**: what may pass is tried again, three attempts in all, one and four
 *   seconds apart, jittered; a refusal is not (S-32, S-34).
 */
export class DeliveryLedger {
  private readonly inFlight = new Map<string, Promise<DeliveryOutcome>>();

  constructor(private readonly tools: DeliveryLedgerTools) {}

  /**
   * @param reference makes the reference of a new delivery — called only when the key has none
   * @throws whatever [attempt] throws, once the delivery is written `failed` with `unknown`
   */
  deliver(
    key: DeliveryKey,
    reference: () => string,
    attempt: DeliveryAttempt,
  ): Promise<DeliveryOutcome> {
    const name = keyText(key);
    const running = this.inFlight.get(name);
    if (running !== undefined) {
      return running;
    }
    const work = this.run(key, reference, attempt).finally(() => {
      this.inFlight.delete(name);
    });
    this.inFlight.set(name, work);
    return work;
  }

  private async run(
    key: DeliveryKey,
    reference: () => string,
    attempt: DeliveryAttempt,
  ): Promise<DeliveryOutcome> {
    const { store, ids, instance } = this.tools;
    const { created, delivery } = await store.begin({
      id: ids.next(),
      key,
      reference: reference(),
      claimedBy: instance,
      at: this.tools.now(),
    });
    if (created) {
      return this.withRetries(delivery, attempt);
    }
    return this.found(delivery, attempt);
  }

  /** A delivery the key already had: answered, retried at a person's word, or resent once. */
  private async found(
    delivery: StoredDelivery,
    attempt: DeliveryAttempt,
  ): Promise<DeliveryOutcome> {
    const { store, instance } = this.tools;
    if (delivery.status === 'sent') {
      return already(delivery);
    }
    if (delivery.status === 'failed') {
      return (await store.reopen(delivery.id, instance, this.tools.now()))
        ? this.withRetries(delivery, attempt)
        : this.asStored(delivery.id);
    }
    if (delivery.resendCount > 0) {
      return this.failed(delivery, 'unknown', delivery.attempts);
    }
    return (await store.claimResend(delivery.id, instance, this.tools.now()))
      ? this.resend(delivery, attempt)
      : this.asStored(delivery.id);
  }

  /** The attempts of the policy, until one is taken, a refusal, or the last one. */
  private async withRetries(
    delivery: StoredDelivery,
    attempt: DeliveryAttempt,
  ): Promise<DeliveryOutcome> {
    const policy = this.tools.policy ?? DELIVERY_RETRY;
    for (let number = 1; ; number += 1) {
      const result = await this.guarded(delivery, number, attempt);
      if (result.outcome === 'accepted') {
        return this.sent(delivery, 'sent', number, answerOf(result));
      }
      if (!('retryable' in result) || !result.retryable || number >= policy.attempts) {
        return this.failed(
          delivery,
          result.outcome,
          number,
          'params' in result ? result.params : undefined,
        );
      }
      const random = this.tools.random ?? Math.random;
      await this.tools.sleep(retryDelayMs(policy, number, result.retryAfterMs ?? null, random));
    }
  }

  /** The one resend of an uncertain delivery (D-16): taken, or `unknown` — never another. */
  private async resend(
    delivery: StoredDelivery,
    attempt: DeliveryAttempt,
  ): Promise<DeliveryOutcome> {
    const attempts = delivery.attempts + 1;
    const result = await this.guarded(delivery, attempts, attempt);
    return result.outcome === 'accepted'
      ? this.sent(delivery, 'resent', attempts, answerOf(result))
      : this.failed(delivery, 'unknown', attempts);
  }

  /** One attempt; one that throws leaves the delivery `failed` with `unknown`, and the throw goes on. */
  private async guarded(
    delivery: StoredDelivery,
    number: number,
    attempt: DeliveryAttempt,
  ): Promise<DeliveryAttemptResult> {
    try {
      return await attempt(delivery.reference);
    } catch (error) {
      await this.tools.store.finish(delivery.id, {
        status: 'failed',
        outcome: 'unknown',
        attempts: number,
        at: this.tools.now(),
      });
      throw error;
    }
  }

  private async sent(
    delivery: StoredDelivery,
    how: 'sent' | 'resent',
    attempts: number,
    answer: DeliveryAnswer | null,
  ): Promise<DeliveryOutcome> {
    await this.tools.store.finish(delivery.id, {
      status: 'sent',
      outcome: 'accepted',
      attempts,
      at: this.tools.now(),
      ...(answer === null ? {} : { answer }),
    });
    return { kind: 'delivered', reference: delivery.reference, how, attempts, answer };
  }

  private async failed(
    delivery: StoredDelivery,
    outcome: string,
    attempts: number,
    params?: Readonly<Record<string, string | number>>,
  ): Promise<DeliveryOutcome> {
    await this.tools.store.finish(delivery.id, {
      status: 'failed',
      outcome,
      attempts,
      at: this.tools.now(),
    });
    return {
      kind: 'failed',
      reference: delivery.reference,
      outcome,
      attempts,
      ...(params === undefined ? {} : { params }),
    };
  }

  /**
   * The delivery as another process left it, after it won the race: sent is sent; anything else —
   * still in its hands, or failed — is uncertain from here (S-127).
   */
  private async asStored(id: string): Promise<DeliveryOutcome> {
    const stored = await this.tools.store.read(id);
    if (stored?.status === 'sent') {
      return already(stored);
    }
    return {
      kind: 'failed',
      reference: stored?.reference ?? '',
      outcome: 'unknown',
      attempts: stored?.attempts ?? 0,
    };
  }
}

/** What an accepted attempt said the destination answered — `null` when it kept nothing. */
function answerOf(result: DeliveryAttemptResult): DeliveryAnswer | null {
  return 'answer' in result ? (result.answer ?? null) : null;
}

/** The word of a delivery in the trail: `accepted`, `already`, `resent`, or why it failed. */
export function deliveryWord(outcome: DeliveryOutcome): string {
  if (outcome.kind === 'failed') {
    return outcome.outcome;
  }
  return outcome.how === 'sent' ? 'accepted' : outcome.how;
}

/** A delivery sent before, said again as it was — its answer too (S-28, D-39). */
function already(delivery: StoredDelivery): DeliveryOutcome {
  return {
    kind: 'delivered',
    reference: delivery.reference,
    how: 'already',
    attempts: delivery.attempts,
    answer: delivery.answer ?? null,
  };
}

/** The key as one text — what a delivery in flight in this process is found by. */
function keyText(key: DeliveryKey): string {
  return [key.runId, String(key.item ?? '-'), key.step, String(key.visit), key.channel].join('|');
}
