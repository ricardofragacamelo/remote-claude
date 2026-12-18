import type { UserId } from '@domain/auth';

/**
 * Where the address the identity provider verified goes, once a token carrying it is accepted
 * (plan 37, B-04, D-07).
 *
 * `auth` declares it and `mail` implements it — the arrow is `mail → auth`, so `auth` never imports
 * `mail` (docs/architecture/backend/03-modules.md#mail). The address is for one use only: being the
 * destination of the user's own mail. It never identifies anybody (the key stays the `sub`) and never
 * authorises anything.
 */
export interface VerifiedAddresses {
  /**
   * [address] was in a token of [userId] issued at [issuedAt] (`null` when the token says no `iat`).
   * Never throws: a failure to keep the address is the mail's problem, not the request's.
   */
  seen(userId: UserId, address: string, issuedAt: Date | null): Promise<void>;
}

export const VERIFIED_ADDRESSES = Symbol('VerifiedAddresses');
