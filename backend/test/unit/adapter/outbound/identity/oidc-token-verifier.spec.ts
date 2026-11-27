import { generateKeyPair, SignJWT } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';

import { AcceptedIssuers } from '@adapter/outbound/identity/accepted-issuers';
import { OidcTokenVerifier } from '@adapter/outbound/identity/oidc-token-verifier.adapter';
import { TokenExpiredError, UnauthenticatedError } from '@domain/auth';
import type { AppConfig } from '@infra/config/environment';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { AUDIENCE, FakeIdentityProvider, ISSUER } from '../../../../support/identity/fake-oidc';
import { StubFetch } from '../../../../support/identity/stub-fetch';

const WELL_KNOWN = `${ISSUER}/.well-known/openid-configuration`;
const JWKS_URI = `${ISSUER}/protocol/openid-connect/certs`;

const config = {
  oidc: { audience: AUDIENCE },
} as AppConfig;

describe('OidcTokenVerifier', () => {
  let provider: FakeIdentityProvider;
  let log: RecordingLogger;
  let verifier: OidcTokenVerifier;

  beforeEach(async () => {
    provider = await FakeIdentityProvider.create();
    const clock = new FixedClock(new Date());
    const http = new StubFetch()
      .on(WELL_KNOWN, { body: provider.discoveryDocument() })
      .on(JWKS_URI, { body: provider.jwks() });

    log = new RecordingLogger();
    verifier = new OidcTokenVerifier(
      new AcceptedIssuers([ISSUER], clock, http.fetch),
      config,
      log.logger,
    );
  });

  it('accepts a token the issuer signed for this audience', async () => {
    const verified = await verifier.verify(await provider.accessToken({ subject: 'auth|42' }));

    expect(verified.subject).toBe('auth|42');
    expect(verified.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it.each([
    ['remote-claude-mobile', 'remote-claude-mobile'],
    [null, null],
    ['', null],
  ])(
    'reads the client the token was issued to from %j as %j (plan 25, B-32)',
    async (azp, clientId) => {
      const verified = await verifier.verify(await provider.accessToken({ clientId: azp }));

      expect(verified.clientId).toBe(clientId);
    },
  );

  it('reads `auth_time` into a date, when the provider emits it — plan 12, D-02', async () => {
    const authTime = new Date('2026-11-20T11:58:00.000Z');

    const verified = await verifier.verify(await provider.accessToken({ authTime }));

    expect(verified.authTime).toEqual(authTime);
  });

  it('carries no `authTime` when the token has no `auth_time` claim', async () => {
    const verified = await verifier.verify(await provider.accessToken());

    expect(verified.authTime).toBeNull();
  });

  it('refuses a token signed by a key the issuer never published', async () => {
    await expect(verifier.verify(await provider.forgedToken())).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('refuses a token minted for another audience', async () => {
    await expect(
      verifier.verify(await provider.accessToken({ audience: 'https://someone.else' })),
    ).rejects.toThrow(UnauthenticatedError);
  });

  it('refuses a token from another issuer', async () => {
    await expect(
      verifier.verify(await provider.accessToken({ issuer: 'https://evil.test' })),
    ).rejects.toThrow(UnauthenticatedError);
  });

  it('tells an expired credential apart, so the client knows to renew', async () => {
    const expired = await provider.accessToken({ expiresAt: new Date(Date.now() - 120_000) });

    await expect(verifier.verify(expired)).rejects.toThrow(TokenExpiredError);
  });

  it('still accepts a token that expired within the clock tolerance', async () => {
    const barely = await provider.accessToken({ expiresAt: new Date(Date.now() - 30_000) });

    await expect(verifier.verify(barely)).resolves.toMatchObject({ subject: 'auth|42' });
  });

  it('refuses a token that is not valid yet', async () => {
    const future = await provider.accessToken({ notBefore: new Date(Date.now() + 600_000) });

    await expect(verifier.verify(future)).rejects.toThrow(UnauthenticatedError);
  });

  it('refuses `alg: none`, which is the classic attempt', async () => {
    await expect(verifier.verify(provider.unsignedToken())).rejects.toThrow(UnauthenticatedError);
  });

  it('refuses an algorithm outside the allowlist, whatever the token says about itself', async () => {
    await expect(verifier.verify(await provider.symmetricToken())).rejects.toThrow(
      UnauthenticatedError,
    );
    expect(log.withOp('auth.verify')[0]?.['err']).toMatchObject({
      message: expect.stringContaining('HS256'),
    });
  });

  it.each([
    ['no email claim', { email: null }],
    ['an empty email claim', { email: '' }],
    ['no email_verified claim', { emailVerified: null }],
    ['email_verified: false', { emailVerified: false }],
  ])('refuses a token with %s (S-61)', async (_label, overrides) => {
    await expect(verifier.verify(await provider.accessToken(overrides))).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('refuses a token whose header names no key', async () => {
    const headerless = `${Buffer.from(JSON.stringify({ alg: 'RS256' })).toString('base64url')}.e30.`;

    await expect(verifier.verify(headerless)).rejects.toThrow(UnauthenticatedError);
  });

  it('refuses a token whose key id the issuer does not publish', async () => {
    await expect(
      verifier.verify(await provider.accessToken({ keyId: 'kid-nobody-has' })),
    ).rejects.toThrow(UnauthenticatedError);
  });

  it('refuses a token carrying no subject claim', async () => {
    await expect(verifier.verify(await provider.subjectlessToken())).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('refuses something that is not a token at all', async () => {
    await expect(verifier.verify('not.a.token')).rejects.toThrow(UnauthenticatedError);
  });

  it('writes the exact reason to the log, and never into the error the caller sees', async () => {
    expect.assertions(3);

    try {
      await verifier.verify(await provider.accessToken({ audience: 'https://someone.else' }));
    } catch (error) {
      expect((error as UnauthenticatedError).code).toBe('UNAUTHENTICATED');
      expect((error as UnauthenticatedError).params).toEqual({});
      expect(log.withOp('auth.verify')).toHaveLength(1);
    }
  });

  it('never writes the token itself', async () => {
    const token = await provider.accessToken({ audience: 'https://someone.else' });

    await verifier.verify(token).catch(() => undefined);

    expect(JSON.stringify(log.lines)).not.toContain(token);
  });

  // ADR-021 · plan 10, B-26
  describe('one realm through two origins', () => {
    /** The same realm, reached through the web server that forwards `/realms` (B-25). */
    const THROUGH_WEB = 'http://localhost:5173/realms/remote-claude';
    const WEB_WELL_KNOWN = `${THROUGH_WEB}/.well-known/openid-configuration`;
    const WEB_JWKS_URI = `${THROUGH_WEB}/protocol/openid-connect/certs`;

    let clock: FixedClock;
    let http: StubFetch;
    let both: OidcTokenVerifier;

    beforeEach(() => {
      clock = new FixedClock(new Date());
      // The key set is the realm's, not the origin's — the same keys answer at both (B-25).
      http = new StubFetch()
        .on(WELL_KNOWN, { body: provider.discoveryDocument() })
        .on(JWKS_URI, { body: provider.jwks() })
        .on(WEB_WELL_KNOWN, { body: provider.discoveryDocument(THROUGH_WEB) })
        .on(WEB_JWKS_URI, { body: provider.jwks() });
      both = new OidcTokenVerifier(
        new AcceptedIssuers([ISSUER, THROUGH_WEB], clock, http.fetch),
        config,
        log.logger,
      );
    });

    const fromWeb = (): Promise<string> =>
      provider.accessToken({ issuer: THROUGH_WEB, subject: 'auth|web' });

    it('accepts a token of each listed issuer, each against its own discovery (S-86)', async () => {
      await expect(both.verify(await provider.accessToken())).resolves.toMatchObject({
        subject: 'auth|42',
      });
      await expect(both.verify(await fromWeb())).resolves.toMatchObject({ subject: 'auth|web' });

      expect(http.countOf(WELL_KNOWN)).toBe(1);
      expect(http.countOf(WEB_WELL_KNOWN)).toBe(1);
    });

    it('refuses an issuer outside the list before fetching anything for it, and says so only in the log (S-87)', async () => {
      const outsider = 'http://localhost:9999/realms/remote-claude';

      await expect(both.verify(await provider.accessToken({ issuer: outsider }))).rejects.toThrow(
        UnauthenticatedError,
      );

      expect(http.calls.some((url) => url.startsWith('http://localhost:9999'))).toBe(false);
      expect(log.withOp('auth.verify')[0]?.['err']).toMatchObject({
        message: expect.stringContaining('"iss"'),
      });
    });

    it('refuses a token that carries no issuer at all (S-87)', async () => {
      const anonymous = await new SignJWT({
        email: 'dev@remote-claude.local',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: provider.keyId })
        .setSubject('auth|42')
        .setAudience(AUDIENCE)
        .setExpirationTime('15m')
        .sign((await generateKeyPair('RS256')).privateKey);

      await expect(both.verify(anonymous)).rejects.toThrow(UnauthenticatedError);
      expect(http.calls).toEqual([]);
    });

    it('does not let a token of one origin pass as the other: `iss` is still compared byte for byte', async () => {
      // A document that names the other origin is the wrong provider for this issuer, and is refused.
      const lying = new StubFetch()
        .on(WEB_WELL_KNOWN, { body: provider.discoveryDocument(ISSUER) })
        .on(JWKS_URI, { body: provider.jwks() });
      const verifier = new OidcTokenVerifier(
        new AcceptedIssuers([ISSUER, THROUGH_WEB], clock, lying.fetch),
        config,
        log.logger,
      );

      await expect(verifier.verify(await fromWeb())).rejects.toThrow(UnauthenticatedError);
    });

    it('reads each discovery and each key set once for a burst of both issuers at boot (S-89)', async () => {
      const tokens = [await provider.accessToken(), await fromWeb()];

      const verified = await Promise.all(
        Array.from({ length: 12 }, (_, index) => both.verify(tokens[index % 2] ?? '')),
      );

      expect(verified).toHaveLength(12);
      expect(http.countOf(WELL_KNOWN)).toBe(1);
      expect(http.countOf(JWKS_URI)).toBe(1);
      expect(http.countOf(WEB_WELL_KNOWN)).toBe(1);
      expect(http.countOf(WEB_JWKS_URI)).toBe(1);
    });

    it('keeps the last good document of the issuer whose revalidation fails, and leaves the other alone (S-90)', async () => {
      http.on(WEB_WELL_KNOWN, { status: 503 });
      await both.verify(await provider.accessToken());
      await both.verify(await fromWeb());

      clock.advance(3_600_001);

      // The web origin's revalidation answers 503: its last good document still serves.
      await expect(both.verify(await fromWeb())).resolves.toMatchObject({ subject: 'auth|web' });
      // The provider's own origin revalidates on its own, untouched by the other's failure.
      await expect(both.verify(await provider.accessToken())).resolves.toMatchObject({
        subject: 'auth|42',
      });

      expect(http.countOf(WEB_WELL_KNOWN)).toBe(2);
      expect(http.countOf(WELL_KNOWN)).toBe(2);
    });

    it('refuses the issuer whose first discovery fails, and still accepts the other (S-90)', async () => {
      const halfway = new StubFetch()
        .on(WELL_KNOWN, { body: provider.discoveryDocument() })
        .on(JWKS_URI, { body: provider.jwks() })
        .on(WEB_WELL_KNOWN, { status: 503 });
      const verifier = new OidcTokenVerifier(
        new AcceptedIssuers([ISSUER, THROUGH_WEB], clock, halfway.fetch),
        config,
        log.logger,
      );

      await expect(verifier.verify(await fromWeb())).rejects.toThrow(UnauthenticatedError);
      await expect(verifier.verify(await provider.accessToken())).resolves.toMatchObject({
        subject: 'auth|42',
      });
    });
  });
});
