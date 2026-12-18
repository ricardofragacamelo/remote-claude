/** The address the identity provider verified for a user, as kept (plan 37, B-04, D-07). */
export interface UserAddress {
  readonly address: string;
  /** Who verified it — the identity provider, the only verifier this plan has. */
  readonly verifiedBy: 'identity-provider';
  /** When this address was first seen in a token. */
  readonly firstSeenAt: Date;
  /** The `iat` of the token that last recorded it. */
  readonly lastSeenAt: Date;
  /** When the user last sent themselves a test mail — `null` for never (B-07). */
  readonly lastTestAt: Date | null;
}

/**
 * `recorded` — the address is the user's now; `unchanged` — it already was, nothing written;
 * `stale` — a more recent token already said another one, and that one stays (S-08).
 */
export type AddressRecording = 'recorded' | 'unchanged' | 'stale';

/**
 * The book of each user's verified address (plan 37, B-04): one per user, the one of the token with
 * the most recent `iat` — the address the provider stopped asserting stops counting (D-07).
 */
export interface UserAddressBook {
  /** [address] seen in a token of [userId] issued at [at] — kept when no later token said another. */
  record(userId: string, address: string, at: Date): Promise<AddressRecording>;
  /** The address of [userId] now — `null` before the backend has seen one (S-10). */
  current(userId: string): Promise<UserAddress | null>;
  /** [userId] sent themselves a test mail at [at]. Nothing when they have no address. */
  tested(userId: string, at: Date): Promise<void>;
}

export const USER_ADDRESS_BOOK = Symbol('UserAddressBook');
