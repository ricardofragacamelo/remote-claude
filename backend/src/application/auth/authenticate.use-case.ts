import { UserId } from '@domain/auth';
import type { AccessTokenVerifier } from './ports/access-token-verifier.port';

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
  constructor(private readonly verifier: AccessTokenVerifier) {}

  async execute(token: string): Promise<Authentication> {
    const verified = await this.verifier.verify(token);

    return {
      userId: UserId.create(verified.subject),
      expiresAt: verified.expiresAt,
      clientId: verified.clientId,
      authTime: verified.authTime,
    };
  }
}
