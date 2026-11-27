import { createHash } from 'node:crypto';

/**
 * The characters a verification code is written in: no `0`/`O`, no `1`/`I`/`L` — the pairs a
 * person reading a phone screen aloud, or comparing it with a laptop's, confuses (plan 17, D-04).
 * Thirty-one of them.
 */
export const VERIFICATION_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** How many characters of the alphabet a code carries, before the separator that groups them. */
export const VERIFICATION_CODE_LENGTH = 6;

/** What separates the two groups of three, so `K7M-2QX` reads as two short words. */
const GROUP_SEPARATOR = '-';

/**
 * Namespaces the hash: the same installation id hashed for another purpose never gives this code,
 * and this code is never a hash anybody else computes over the same id.
 */
const DOMAIN = 'remote-claude/device-verification-code/v1';

/**
 * The short code a device is recognised by — the same one on the phone and in the browser's
 * approval dialog (plan 17, D-04).
 *
 * Derived from the installation id by a hash, so it is **stable** (the same id always gives the
 * same code, and nothing has to be stored for that), **short** (six characters, in two groups of
 * three) and **not the id**: it is never a prefix, a suffix or any stretch of it — when a hash
 * happens to land on one, the next one is taken, deterministically.
 *
 * It is not a secret and it authenticates nothing: whoever holds the account sees the same code on
 * both sides. What it answers is "is this pending device the phone in my hand?".
 *
 * @param derive round `n` of the derivation; injected only so a test can make a round land inside
 *   the id, which a real hash does about once in a billion
 */
export function verificationCodeOf(
  installId: string,
  derive: (installId: string, round: number) => string = deriveVerificationCode,
): string {
  const haystack = installId.toUpperCase();

  for (let round = 0; ; round += 1) {
    const code = derive(installId, round);

    if (!haystack.includes(code)) {
      return `${code.slice(0, 3)}${GROUP_SEPARATOR}${code.slice(3)}`;
    }
  }
}

/** Round `round` of the hash, written in the alphabet: six characters, no separator. */
export function deriveVerificationCode(installId: string, round: number): string {
  const digest = createHash('sha256').update(`${DOMAIN}\u0000${String(round)}\u0000${installId}`);
  // Forty-eight bits, read as one number and written in base 31 — six digits of it fit in
  // 31^6 ≈ 8.9 × 10^8, so the bias of the modulo over 2^48 is below one part in a hundred thousand.
  let value = digest.digest().readUIntBE(0, 6);
  let code = '';

  for (let position = 0; position < VERIFICATION_CODE_LENGTH; position += 1) {
    code += VERIFICATION_CODE_ALPHABET.charAt(value % VERIFICATION_CODE_ALPHABET.length);
    value = Math.floor(value / VERIFICATION_CODE_ALPHABET.length);
  }

  return code;
}
