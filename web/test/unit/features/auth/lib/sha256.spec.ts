import { createHash, randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { sha256 } from '@/features/auth/lib/sha256';

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');

describe('sha256 — for a page with no secure context', () => {
  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
  ])('hashes the FIPS 180-4 example %j', (message, expected) => {
    expect(hex(sha256(new TextEncoder().encode(message)))).toBe(expected);
  });

  it('agrees with Node on lengths around the block boundaries and over several blocks', () => {
    for (const length of [55, 56, 63, 64, 65, 119, 120, 1000]) {
      const message = randomBytes(length);
      expect(hex(sha256(new Uint8Array(message))), String(length)).toBe(
        createHash('sha256').update(message).digest('hex'),
      );
    }
  });
});
