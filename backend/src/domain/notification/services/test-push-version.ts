/** A semantic version's core: major, minor, patch. */
type VersionCore = readonly [number, number, number];

/** The core of {@link TEST_PUSH_MIN_APP_VERSION}, as numbers. */
const MINIMUM: VersionCore = [0, 0, 2];

/**
 * The first version of the app that knows the `test` kind (plan 17, B-15): `0.0.2`. Every build
 * before it reports `0.0.1+1`, and would drop the test in the foreground and show it only in the
 * background — the opposite of what the test is for — so the backend does not send it there.
 */
export const TEST_PUSH_MIN_APP_VERSION = MINIMUM.join('.');

/** `major.minor.patch`, then optionally a pre-release (`-…`) or build (`+…`) suffix. */
const SEMVER_CORE = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;

/**
 * Whether an app reporting `appVersion` shows a test notification.
 *
 * Only the semantic-version **core** counts — `0.0.2+2` and `0.0.2-beta` are `0.0.2` — compared
 * number by number, never as text (`0.0.10` is after `0.0.9`). A version with no readable core is
 * too old: refusing a test costs one `409`, sending one the app cannot show costs a silent
 * notification nobody can explain (S-76).
 */
export function recognisesTestPush(appVersion: string): boolean {
  const match = SEMVER_CORE.exec(appVersion.trim());

  if (match === null) {
    return false;
  }

  const [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const difference = major - MINIMUM[0] || minor - MINIMUM[1] || patch - MINIMUM[2];

  return difference >= 0;
}
