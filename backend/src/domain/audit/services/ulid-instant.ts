/** The alphabet of a ULID — Crockford's base 32, without I, L, O and U. */
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A ULID, as the domain's `IdGenerator` mints them: 26 characters of that alphabet. */
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** Whether `value` is a ULID. */
export function isUlid(value: string): boolean {
  return ULID.test(value);
}

/**
 * The instant a ULID was minted at — its first ten characters, milliseconds since the epoch.
 *
 * What tells a line the retention took (`410`) from one that never existed (`404`): the instant is
 * compared with the latest cutoff the purge reached (plan 14, D-07).
 *
 * @returns the instant, or `null` when `value` is not a ULID
 */
export function ulidInstant(value: string): Date | null {
  if (!isUlid(value)) {
    return null;
  }

  let milliseconds = 0;
  for (const character of value.slice(0, 10)) {
    milliseconds = milliseconds * 32 + CROCKFORD.indexOf(character);
  }

  return new Date(milliseconds);
}
