import { describe, expect, it } from 'vitest';

import { AuthenticateUseCase } from '@application/auth';
import type { AccessTokenVerifier } from '@application/auth';
import { InvalidUserIdError, TokenExpiredError } from '@domain/auth';

const expiresAt = new Date('2026-09-13T12:15:00.000Z');

const verifier = (subject: string): AccessTokenVerifier => ({
  verify: () =>
    Promise.resolve({ subject, expiresAt, clientId: 'remote-claude-mobile', authTime: null }),
});

describe('AuthenticateUseCase', () => {
  it('turns a valid token into an identity anchored on the subject claim', async () => {
    const authentication = await new AuthenticateUseCase(verifier('auth|42')).execute('token');

    expect(authentication.userId.value).toBe('auth|42');
    expect(authentication.expiresAt).toEqual(expiresAt);
    expect(authentication.clientId).toBe('remote-claude-mobile');
  });

  it('refuses a token whose subject claim is unusable', async () => {
    await expect(new AuthenticateUseCase(verifier('  ')).execute('token')).rejects.toThrow(
      InvalidUserIdError,
    );
  });

  it('lets the verifier decide that the credential expired', async () => {
    const expired: AccessTokenVerifier = { verify: () => Promise.reject(new TokenExpiredError()) };

    await expect(new AuthenticateUseCase(expired).execute('token')).rejects.toThrow(
      TokenExpiredError,
    );
  });
});

describe('the verified address on the way — plan 37, B-04', () => {
  it('hands the address and the time of the token to the book, and nothing without an address', async () => {
    const seen: [string, string, Date | null][] = [];
    const addresses = {
      seen: (userId: { value: string }, address: string, issuedAt: Date | null) =>
        Promise.resolve(void seen.push([userId.value, address, issuedAt])),
    };
    const issuedAt = new Date('2026-12-18T10:00:00.000Z');
    const with_ = (email?: string, at?: Date | null): AccessTokenVerifier => ({
      verify: () =>
        Promise.resolve({
          subject: 'auth|42',
          expiresAt,
          clientId: null,
          authTime: null,
          ...(email === undefined ? {} : { email }),
          ...(at === undefined ? {} : { issuedAt: at }),
        }),
    });

    await new AuthenticateUseCase(with_('a@example.com', issuedAt), addresses).execute('t');
    await new AuthenticateUseCase(with_('b@example.com'), addresses).execute('t');
    await new AuthenticateUseCase(with_(), addresses).execute('t');

    expect(seen).toEqual([
      ['auth|42', 'a@example.com', issuedAt],
      ['auth|42', 'b@example.com', null],
    ]);
  });
});
