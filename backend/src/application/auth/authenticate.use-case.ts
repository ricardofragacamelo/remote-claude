import { UserId } from '@domain/auth';
import type { AccessTokenVerifier } from './ports/access-token-verifier.port';
import type { VerifiedAddresses } from './ports/verified-addresses.port';

/** Who the caller is, and until when the credential holds. */
export interface Authentication {
  readonly userId: UserId;
  readonly expiresAt: Date;

  /** The client the token was issued to (`azp`), `null` when it names none. */
  readonly clientId: string | null;

  /** The `auth_time` claim, `null` when the token carries none (plan 12, D-02). */
  readonly authTime: Date | null;
}

/**
 * Turns an access token into an identity.
 *
 * There is no password anywhere in this system: the backend is a Resource Server, it validates
 * what the provider issued and never issues anything itself.
 */
export class AuthenticateUseCase {
  constructor(
    private readonly verifier: AccessTokenVerifier,
    private readonly addresses: VerifiedAddresses | null = null,
  ) {}

  /**
   * The address the token carries goes to {@link VerifiedAddresses} on the way (plan 37, B-04): the
   * one of the most recent token is the user's mail destination, and nothing here decides more.
   */
  async execute(token: string): Promise<Authentication> {
    const verified = await this.verifier.verify(token);
    const userId = UserId.create(verified.subject);

    if (this.addresses !== null && verified.email !== undefined) {
      await this.addresses.seen(userId, verified.email, verified.issuedAt ?? null);
    }

    return {
      userId,
      expiresAt: verified.expiresAt,
      clientId: verified.clientId,
      authTime: verified.authTime,
    };
  }
}
