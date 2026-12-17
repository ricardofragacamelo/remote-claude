/**
 * Proof Key for Code Exchange.
 *
 * A single-page application is a **public** client: everything in the bundle is readable, so there
 * is no client secret to prove with. PKCE is what replaces it — the app proves that the code being
 * exchanged is the one it asked for. See docs/architecture/shared/08-authentication.md.
 */

import { sha256 } from '../lib/sha256';

/** RFC 7636 puts the verifier between 43 and 128 characters; 32 random bytes lands at 43. */
const VERIFIER_BYTES = 32;

/** Random bytes, base64url — the alphabet every OIDC parameter is allowed to use. */
export function randomToken(bytes = VERIFIER_BYTES): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** The verifier the app keeps, and the challenge it publishes. */
export interface PkcePair {
  readonly verifier: string;
  readonly challenge: string;
}

/**
 * A verifier and its S256 challenge.
 *
 * `S256`, never `plain`: a plain challenge is the verifier, and anyone who can read the
 * authorization request can then redeem the code.
 */
export async function createPkcePair(): Promise<PkcePair> {
  const verifier = randomToken();
  return { verifier, challenge: base64Url(await digestOf(new TextEncoder().encode(verifier))) };
}

/**
 * SHA-256 by the browser when it offers it, by our own code when it does not: `crypto.subtle` exists
 * only in a secure context, and the web reached by this machine's address on the local network, over
 * plain HTTP, is not one — signing in there must still work.
 */
async function digestOf(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const subtle = (globalThis.crypto as Crypto | undefined)?.subtle as SubtleCrypto | undefined;
  return subtle === undefined
    ? sha256(bytes)
    : new Uint8Array(await subtle.digest('SHA-256', bytes));
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
