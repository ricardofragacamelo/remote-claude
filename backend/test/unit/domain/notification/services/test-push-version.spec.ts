import { describe, expect, it } from 'vitest';

import { recognisesTestPush, TEST_PUSH_MIN_APP_VERSION } from '@domain/notification';

/** Plan 17, B-12 · S-76: the app too old to show the `test` kind is never sent one. */
describe('recognisesTestPush — the minimum app version', () => {
  it('is 0.0.2, the first build that knows the kind', () => {
    expect(TEST_PUSH_MIN_APP_VERSION).toBe('0.0.2');
  });

  it.each(['0.0.2', '0.0.2+2', '0.0.2-beta.1', '0.0.3', '0.1.0', '1.0.0', '0.0.10', ' 0.0.2+2 '])(
    'recognises %s',
    (version) => {
      expect(recognisesTestPush(version)).toBe(true);
    },
  );

  // S-76: every build before the bump reports 0.0.1+1; a version with no readable core is too old.
  it.each(['0.0.1+1', '0.0.1', '0.0.0', '', 'e2e', '1.0', 'v0.0.2', '0.0.2.1', 'latest'])(
    'refuses %s — S-76',
    (version) => {
      expect(recognisesTestPush(version)).toBe(false);
    },
  );

  // Compared number by number, never as text: "0.0.10" sorts before "0.0.9" as a string.
  it('compares the numbers, not the text', () => {
    expect(recognisesTestPush('0.0.10')).toBe(true);
    expect(recognisesTestPush('0.0.1')).toBe(false);
  });
});
