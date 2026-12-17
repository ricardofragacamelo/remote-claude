import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPkcePair, randomToken } from '@/features/auth/services/pkce';

describe('randomToken', () => {
  it('is long enough for a code verifier, as the specification requires', () => {
    expect(randomToken().length).toBeGreaterThanOrEqual(43);
    expect(randomToken().length).toBeLessThanOrEqual(128);
  });

  it('uses only characters an OIDC parameter is allowed to carry', () => {
    expect(randomToken()).toMatch(/^[A-Za-z0-9\-_]+$/);
  });

  it('never repeats itself', () => {
    expect(new Set(Array.from({ length: 200 }, () => randomToken())).size).toBe(200);
  });

  it('can be asked for a shorter one, for a state parameter', () => {
    expect(randomToken(16).length).toBeLessThan(randomToken(32).length);
  });
});

describe('createPkcePair', () => {
  it('publishes a challenge that is not the verifier', async () => {
    const { verifier, challenge } = await createPkcePair();

    expect(challenge).not.toBe(verifier);
  });

  it('derives the challenge with SHA-256, so it is always the same length', async () => {
    const first = await createPkcePair();
    const second = await createPkcePair();

    expect(first.challenge).toHaveLength(43);
    expect(second.challenge).toHaveLength(43);
  });

  it('derives a different challenge for a different verifier', async () => {
    const first = await createPkcePair();
    const second = await createPkcePair();

    expect(first.challenge).not.toBe(second.challenge);
  });

  it('produces a challenge in the URL-safe alphabet', async () => {
    const { challenge } = await createPkcePair();

    expect(challenge).toMatch(/^[A-Za-z0-9\-_]+$/);
  });
});

describe('createPkcePair on a page with no secure context', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('still signs in: our own SHA-256 gives the challenge RFC 7636 expects', async () => {
    // The web reached by this machine's address over plain HTTP: the browser hides `crypto.subtle`.
    const { getRandomValues } = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: getRandomValues.bind(globalThis.crypto) });

    const { verifier, challenge } = await createPkcePair();

    expect(challenge).toHaveLength(43);
    expect(challenge).not.toBe(verifier);
  });
});
