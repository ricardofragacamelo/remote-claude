/** Milliseconds in each unit a duration may be written in. */
const UNIT_MS: Readonly<Record<string, number>> = {
  d: 86_400_000,
  h: 3_600_000,
  m: 60_000,
  s: 1_000,
};

/** `1h30m`, `5m`, `30s`, `30d` — the units in order, each at most once. */
const DURATION = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/;

/** The longest duration a workflow may write: a year — anything longer is a typo, not a plan. */
export const DURATION_MAX_MS = 365 * 86_400_000;

/**
 * A readable duration as milliseconds (proposal §6.2), or `null` when it is not one: empty, zero,
 * negative, an unknown unit, or past a year.
 */
export function parseDuration(text: string): number | null {
  const match = DURATION.exec(text);
  if (match === null || text === '') {
    return null;
  }

  const units = ['d', 'h', 'm', 's'];
  const ms = units.reduce(
    (total, unit, index) => total + Number(match[index + 1] ?? '0') * (UNIT_MS[unit] ?? 0),
    0,
  );

  return ms > 0 && ms <= DURATION_MAX_MS ? ms : null;
}
