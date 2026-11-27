import type { UserId } from '@domain/auth';

/** A token the provider refused, and whose device it was sent to. */
export interface RefusedPushToken {
  readonly userId: UserId;
  readonly deviceId: string;

  /** The token **as it was sent** — what is erased only if it is still the device's (B-05). */
  readonly token: string;
}

/**
 * What to do about a token the provider refused.
 *
 * One method, and it is deliberately not "revoke the device": revoking would charge a fresh
 * approval through the browser every time the operating system rotates a token. The device stays
 * approved and starts receiving again the next time the app opens and re-sends
 * ([D-13](../../../../../docs/plans/02-mobile-approval/decisions.md#d-13--o-token-que-morre-calado)).
 *
 * It takes the token that was **sent**, not the device as it is now: a rotation that arrived while
 * the refusal was on its way wrote a new token, and only the refused one may go (plan 17, S-07).
 */
export interface PushTokenRegistry {
  forget(refused: RefusedPushToken): Promise<void>;
}

export const PUSH_TOKEN_REGISTRY = Symbol('PushTokenRegistry');
