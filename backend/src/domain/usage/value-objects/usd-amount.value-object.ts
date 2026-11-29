/** Nano-dollars in one dollar — the resolution money is held at (plan 16, D-03). */
const NANOS_PER_DOLLAR = 1_000_000_000n;

/** The largest amount the database column holds: `numeric(20,9)` keeps eleven whole digits. */
const CEILING_DOLLARS = 100_000_000_000;

/** A decimal amount of dollars, as the wire and the database write it: digits, a point, digits. */
const DECIMAL = /^(\d{1,11})(?:\.(\d{1,9}))?$/;

/**
 * An amount of US dollars, held as a whole number of nano-dollars (plan 16, D-03).
 *
 * A float sums wrong where nobody looks — `0.1 + 0.2` is not `0.3` — and a short turn of a small
 * model costs fractions of a thousandth of a dollar. So the engine's float is turned into nano-dollars
 * **once**, at the edge ({@link UsdAmount.fromFloat}), and from then on every sum is exact: the sum
 * of the deltas of N turns is exactly the last cumulative figure (S-09).
 *
 * Never negative: a cost is spent, never refunded, and a negative figure from the engine is a figure
 * the edge refuses rather than a refund it records.
 */
export class UsdAmount {
  static readonly ZERO = new UsdAmount(0n);

  private constructor(readonly nanos: bigint) {}

  /**
   * [value] dollars, rounded to the nano-dollar — or `null` when it is no amount at all: `NaN`, an
   * infinity, a negative figure, or one past what the column holds (S-15). Rounded through the decimal text of the float, so the
   * value a person would read (`0.30000000000000004` → `0.300000000`) is the one kept.
   */
  static fromFloat(value: number): UsdAmount | null {
    if (!Number.isFinite(value) || value < 0 || value >= CEILING_DOLLARS) {
      return null;
    }

    const [whole = '0', fraction = ''] = value.toFixed(9).split('.');
    return new UsdAmount(BigInt(whole) * NANOS_PER_DOLLAR + BigInt(fraction.padEnd(9, '0')));
  }

  /** [nanos] nano-dollars; `null` for a negative count. */
  static fromNanos(nanos: bigint): UsdAmount | null {
    return nanos < 0n ? null : new UsdAmount(nanos);
  }

  /** A decimal string of dollars (`"12.5"`, `"0.000000001"`), as the database answers; `null` if not one. */
  static parse(text: string): UsdAmount | null {
    const match = DECIMAL.exec(text.trim());

    if (match === null) {
      return null;
    }

    const whole = BigInt(match[1] ?? '0');
    const fraction = BigInt((match[2] ?? '').padEnd(9, '0'));
    return new UsdAmount(whole * NANOS_PER_DOLLAR + fraction);
  }

  plus(other: UsdAmount): UsdAmount {
    return new UsdAmount(this.nanos + other.nanos);
  }

  /** `this − other`, or `null` when it would be negative. */
  minus(other: UsdAmount): UsdAmount | null {
    return UsdAmount.fromNanos(this.nanos - other.nanos);
  }

  isZero(): boolean {
    return this.nanos === 0n;
  }

  compare(other: UsdAmount): number {
    if (this.nanos === other.nanos) {
      return 0;
    }
    return this.nanos < other.nanos ? -1 : 1;
  }

  /**
   * Dollars with exactly [scale] decimal places, rounded half up — `9` for the database (exact),
   * `6` for the wire, `2` for a limit.
   */
  toDecimal(scale = 9): string {
    const step = 10n ** BigInt(9 - scale);
    const rounded = ((this.nanos + step / 2n) / step) * step;
    const whole = rounded / NANOS_PER_DOLLAR;
    const fraction = (rounded % NANOS_PER_DOLLAR).toString().padStart(9, '0').slice(0, scale);
    return scale === 0 ? whole.toString() : `${whole.toString()}.${fraction}`;
  }

  /** The decimal the wire carries: six places, like the `costUsd` of `turn.completed`. */
  toWire(): string {
    return this.toDecimal(6);
  }

  /** [this] ÷ [whole] as a ratio, for a percentage — `null` when [whole] is zero. */
  ratioOf(whole: UsdAmount): number | null {
    return whole.nanos === 0n ? null : Number(this.nanos) / Number(whole.nanos);
  }
}
