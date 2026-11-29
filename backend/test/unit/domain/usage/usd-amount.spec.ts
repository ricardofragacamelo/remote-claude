import { describe, expect, it } from 'vitest';

import { UsdAmount } from '@domain/usage';

/** A small deterministic generator — the same "random" floats on every run, so a failure repeats. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

/** [value] as an amount, failing the test when it is not one. */
function amount(value: number): UsdAmount {
  const parsed = UsdAmount.fromFloat(value);
  if (parsed === null) {
    throw new Error(`${String(value)} is not an amount`);
  }
  return parsed;
}

describe('UsdAmount — plan 16, D-03', () => {
  it.each([
    [0.1 + 0.2, '0.300000000'],
    [1e-9, '0.000000001'],
    [123.456789012, '123.456789012'],
    [0, '0.000000000'],
    [99999.999999999, '99999.999999999'],
  ])('turns %d into %s, without the float’s error — S-14', (value, decimal) => {
    expect(amount(value).toDecimal()).toBe(decimal);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -0.01, 1e11])(
    'refuses %d as an amount — S-15',
    (value) => {
      expect(UsdAmount.fromFloat(value)).toBeNull();
    },
  );

  it('sums the deltas of a run of cumulative floats into exactly the last one — S-09', () => {
    const random = seeded(42);

    for (let run = 0; run < 200; run += 1) {
      let cumulative = 0;
      let previous = UsdAmount.ZERO;
      let sum = UsdAmount.ZERO;

      for (let turn = 0; turn < 1 + Math.floor(random() * 30); turn += 1) {
        cumulative += random() * (random() < 0.5 ? 0.001 : 3);
        const current = amount(cumulative);
        const delta = current.minus(previous);
        expect(delta).not.toBeNull();
        sum = sum.plus(delta ?? UsdAmount.ZERO);
        previous = current;
      }

      expect(sum.nanos).toBe(previous.nanos);
    }
  });

  it('reads back the decimal the database writes', () => {
    expect(UsdAmount.parse('12.5')?.nanos).toBe(12_500_000_000n);
    expect(UsdAmount.parse(' 0.000000001 ')?.nanos).toBe(1n);
    expect(UsdAmount.parse('7')?.toDecimal(2)).toBe('7.00');
    expect(UsdAmount.parse('-1')).toBeNull();
    expect(UsdAmount.parse('1.0000000001')).toBeNull();
    expect(UsdAmount.parse('abc')).toBeNull();
  });

  it('writes six places on the wire, rounded half up, and none when asked', () => {
    expect(amount(1.23456789).toWire()).toBe('1.234568');
    expect(amount(1.2345674).toWire()).toBe('1.234567');
    expect(amount(42.9).toDecimal(0)).toBe('43');
    expect(amount(42.4).toDecimal(0)).toBe('42');
  });

  it('never goes below zero', () => {
    expect(UsdAmount.fromNanos(-1n)).toBeNull();
    expect(amount(1).minus(amount(2))).toBeNull();
    expect(amount(2).minus(amount(1))?.toDecimal(2)).toBe('1.00');
  });

  it('compares, and tells zero', () => {
    expect(amount(1).compare(amount(2))).toBe(-1);
    expect(amount(2).compare(amount(1))).toBe(1);
    expect(amount(1).compare(amount(1))).toBe(0);
    expect(UsdAmount.ZERO.isZero()).toBe(true);
    expect(amount(1e-9).isZero()).toBe(false);
  });

  it('gives a ratio, and none of a zero whole', () => {
    expect(amount(8).ratioOf(amount(10))).toBe(0.8);
    expect(amount(8).ratioOf(UsdAmount.ZERO)).toBeNull();
  });
});
