import { describe, expect, it } from 'vitest';

import {
  daysPeriod,
  decodeCursor,
  encodeCursor,
  isInstant,
  isObject,
  MAX_RANGE_DAYS,
  periodDays,
  resolvePeriod,
} from '@application/usage';
import { UsageCursorInvalidError, UsageRangeTooLongError } from '@domain/usage';

const NOW = new Date('2026-11-29T15:00:00.000Z');

describe('the period of a query — plan 16, B-09', () => {
  it('defaults to the last thirty days, today included, in the zone', () => {
    const period = resolvePeriod({ from: null, to: null }, 'America/Sao_Paulo', NOW);

    expect(periodDays(period)).toEqual({ from: '2026-10-31', to: '2026-11-29' });
    expect(period.from.toISOString()).toBe('2026-10-31T03:00:00.000Z');
    expect(period.to.toISOString()).toBe('2026-11-30T03:00:00.000Z');
  });

  it('accepts a single day and a period exactly at the ceiling — S-36', () => {
    expect(periodDays(resolvePeriod({ from: '2026-11-29', to: '2026-11-29' }, 'UTC', NOW))).toEqual(
      {
        from: '2026-11-29',
        to: '2026-11-29',
      },
    );
    expect(() => resolvePeriod({ from: '2023-12-04', to: '2026-12-03' }, 'UTC', NOW)).not.toThrow();
  });

  it('refuses one day past the ceiling — S-36', () => {
    expect(() => resolvePeriod({ from: '2023-12-03', to: '2026-12-03' }, 'UTC', NOW)).toThrow(
      UsageRangeTooLongError,
    );
    expect(MAX_RANGE_DAYS).toBe(1_096);
  });

  it('builds a period of whole days', () => {
    const period = daysPeriod(
      { year: 2026, month: 2, day: 1 },
      { year: 2026, month: 2, day: 28 },
      'UTC',
    );
    expect(period.to.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });
});

describe('the cursors of the usage reads — plan 16, B-09', () => {
  const isPair = (value: unknown): value is { readonly a: string } =>
    isObject(value) && typeof value['a'] === 'string';

  it('goes out opaque and comes back the same', () => {
    expect(decodeCursor(encodeCursor({ a: 'x' }), isPair)).toEqual({ a: 'x' });
  });

  it.each([
    ['not base64 JSON', 'not json!'],
    ['JSON of another shape', encodeCursor({ b: 1 })],
  ])('refuses a cursor that is %s', (_label, cursor) => {
    expect(() => decodeCursor(cursor, isPair)).toThrow(UsageCursorInvalidError);
  });

  it('tells an instant and an object', () => {
    expect(isInstant('2026-11-29T00:00:00.000Z')).toBe(true);
    expect(isInstant('yesterday')).toBe(false);
    expect(isInstant(3)).toBe(false);
    expect(isObject([])).toBe(false);
    expect(isObject(null)).toBe(false);
  });
});
