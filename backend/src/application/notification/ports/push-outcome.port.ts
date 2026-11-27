import type { UserId } from '@domain/auth';
import type { PushDelivery } from './push.port';

/** What one push to one device came to — and nothing of what it carried. */
export interface PushDeliveryOutcome {
  readonly userId: UserId;
  readonly deviceId: string;
  readonly delivery: PushDelivery;
}

/**
 * Where the outcome of every push goes back to the device it was for (plan 17, D-05).
 *
 * `notification` knows how a push went; `auth` owns the device the screen reads it from. This port is
 * the one arrow between them, pointing the way the module boundary already does — `notification`
 * asking `auth` by use case, never by table (docs/architecture/backend/03-modules.md#fronteiras).
 *
 * The shape is the whole privacy rule: a device, a word. No title, no body, no request id — so none
 * of them can reach the device's row, nor a log written about it (S-26).
 *
 * It **never throws**. A push is a best effort beside a deadline; failing to remember how one went
 * must not fail the next attempt, nor the question it announced.
 */
export interface PushOutcomes {
  record(outcome: PushDeliveryOutcome): Promise<void>;
}

export const PUSH_OUTCOMES = Symbol('PushOutcomes');
