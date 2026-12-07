/** The decimals a cost keeps — the column's `numeric(20, 9)`. */
const SCALE = 9;
const UNIT = 10n ** BigInt(SCALE);

/** A decimal string as billionths, with no float on the way (§8.6): `"0.1"` + `"0.2"` is `"0.3"`. */
function toUnits(amount: string): bigint {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(amount.trim());
  if (match === null) {
    return 0n;
  }
  const whole = BigInt(match[2] === '' ? '0' : (match[2] as string));
  const fraction = BigInt(((match[3] ?? '') + '0'.repeat(SCALE)).slice(0, SCALE));
  const units = whole * UNIT + fraction;
  return match[1] === '-' ? -units : units;
}

function fromUnits(units: bigint): string {
  const sign = units < 0n ? '-' : '';
  const absolute = units < 0n ? -units : units;
  const fraction = (absolute % UNIT).toString().padStart(SCALE, '0');
  return `${sign}${(absolute / UNIT).toString()}.${fraction}`;
}

/** The sum of two costs, as the decimal string the run keeps. */
export function addCost(total: string | null, amount: string | null): string {
  return fromUnits(toUnits(total ?? '0') + toUnits(amount ?? '0'));
}

/** Whether [amount] reached [fraction] of [limit] — `0.8` for the warning, `1` for the stop. */
export function reached(amount: string, limit: number, fraction: number): boolean {
  if (!Number.isFinite(limit) || limit <= 0) {
    return false;
  }
  const ceiling = toUnits((limit * fraction).toFixed(SCALE));
  return toUnits(amount) >= ceiling;
}
