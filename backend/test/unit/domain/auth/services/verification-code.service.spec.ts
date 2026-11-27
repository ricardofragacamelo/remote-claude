import { describe, expect, it } from 'vitest';

import {
  deriveVerificationCode,
  VERIFICATION_CODE_ALPHABET,
  VERIFICATION_CODE_LENGTH,
  verificationCodeOf,
} from '@domain/auth';

/** Plan 17, D-04: a short code to recognise a device by — S-12, S-14. */
describe('the verification code', () => {
  const FORMAT = /^[A-HJKMNP-Z2-9]{3}-[A-HJKMNP-Z2-9]{3}$/;

  // S-12
  it('is the same for the same installation, and differs between two of the same user — S-12', () => {
    const a = verificationCodeOf('3f1c9a52-6a1e-4c3e-9f0e-8d1b2c3d4e5f');

    expect(verificationCodeOf('3f1c9a52-6a1e-4c3e-9f0e-8d1b2c3d4e5f')).toBe(a);
    expect(verificationCodeOf('3f1c9a52-6a1e-4c3e-9f0e-8d1b2c3d4e60')).not.toBe(a);
  });

  // S-14
  it('is six characters of the alphabet without look-alikes, in two groups of three — S-14', () => {
    expect(VERIFICATION_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(VERIFICATION_CODE_ALPHABET).toHaveLength(31);

    for (let index = 0; index < 500; index += 1) {
      const code = verificationCodeOf(`install-${String(index)}`);

      expect(code).toMatch(FORMAT);
      expect(code.replace('-', '')).toHaveLength(VERIFICATION_CODE_LENGTH);
    }
  });

  // S-14
  it('is never a prefix, a suffix or any stretch of the installation id — S-14', () => {
    for (const installId of ['ABCDEF', 'install-1', 'K7M2QXK7M2QX', 'abc-def-ghj']) {
      const code = verificationCodeOf(installId);

      expect(installId.toUpperCase()).not.toContain(code.replace('-', ''));
      expect(installId.toUpperCase()).not.toContain(code);
    }
  });

  it('takes the next round when a round lands inside the id, deterministically', () => {
    const installId = 'xx-abcdef-yy';
    const derive = (id: string, round: number): string =>
      round === 0 ? 'ABCDEF' : deriveVerificationCode(id, round);

    const code = verificationCodeOf(installId, derive);

    expect(code).toBe(
      `${deriveVerificationCode(installId, 1).slice(0, 3)}-${deriveVerificationCode(installId, 1).slice(3)}`,
    );
    expect(verificationCodeOf(installId, derive)).toBe(code);
  });

  it('derives a different code each round, all in the alphabet', () => {
    expect(deriveVerificationCode('install-1', 0)).not.toBe(deriveVerificationCode('install-1', 1));
    expect(deriveVerificationCode('install-1', 3)).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
});
