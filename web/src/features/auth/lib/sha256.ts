/**
 * SHA-256 (FIPS 180-4), for the one place a page without a secure context needs it: the S256
 * challenge of PKCE. A browser hides `crypto.subtle` outside HTTPS and `localhost` — the web reached
 * by this machine's address on the local network, over plain HTTP —, and signing in must still work
 * there. `crypto.getRandomValues`, which makes the secret, is there in every context.
 */

const ROUND_CONSTANTS = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const INITIAL_HASH = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

const rotate = (value: number, by: number): number => (value >>> by) | (value << (32 - by));

/** The bytes of one 32-bit word: every state below is read and written by its offset, never `[i]`. */
const WORD = 4;

/** The message with its padding and its length in bits: a whole number of 64-byte blocks. */
function padded(message: Uint8Array): DataView {
  const length = Math.ceil((message.length + 9) / 64) * 64;
  const bytes = new Uint8Array(length);
  bytes.set(message);
  bytes[message.length] = 0x80;
  const view = new DataView(bytes.buffer);
  view.setUint32(length - 8, Math.floor(message.length / 0x20000000));
  view.setUint32(length - 4, (message.length * 8) >>> 0);
  return view;
}

/** The 64 words of the schedule of one block. */
function schedule(view: DataView, offset: number): DataView {
  const words = new DataView(new ArrayBuffer(64 * WORD));
  const word = (index: number): number => words.getUint32(index * WORD);
  for (let index = 0; index < 16; index += 1) {
    words.setUint32(index * WORD, view.getUint32(offset + index * WORD));
  }
  for (let index = 16; index < 64; index += 1) {
    const early = word(index - 15);
    const late = word(index - 2);
    const s0 = rotate(early, 7) ^ rotate(early, 18) ^ (early >>> 3);
    const s1 = rotate(late, 17) ^ rotate(late, 19) ^ (late >>> 10);
    words.setUint32(index * WORD, (word(index - 16) + s0 + word(index - 7) + s1) >>> 0);
  }
  return words;
}

/** One block folded into the hash so far. */
function compress(hash: DataView, words: DataView): void {
  const state = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => hash.getUint32(index * WORD));
  let [a, b, c, d, e, f, g, h] = state as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  ROUND_CONSTANTS.forEach((constant, index) => {
    const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
    const choice = (e & f) ^ (~e & g);
    const first = (h + s1 + choice + constant + words.getUint32(index * WORD)) >>> 0;
    const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const second = (s0 + majority) >>> 0;
    [h, g, f, e, d, c, b, a] = [g, f, e, (d + first) >>> 0, c, b, a, (first + second) >>> 0];
  });
  [a, b, c, d, e, f, g, h].forEach((value, index) => {
    hash.setUint32(index * WORD, (hash.getUint32(index * WORD) + value) >>> 0);
  });
}

/** The SHA-256 digest of `message`, 32 bytes. */
export function sha256(message: Uint8Array): Uint8Array {
  const view = padded(message);
  const hash = new DataView(new ArrayBuffer(8 * WORD));
  INITIAL_HASH.forEach((value, index) => {
    hash.setUint32(index * WORD, value);
  });
  for (let offset = 0; offset < view.byteLength; offset += 64) {
    compress(hash, schedule(view, offset));
  }
  return new Uint8Array(hash.buffer);
}
