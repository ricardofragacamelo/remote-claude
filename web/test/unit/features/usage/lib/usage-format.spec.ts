import { describe, expect, it } from 'vitest';

import {
  approximateText,
  changeOf,
  comparable,
  dollarsOf,
  formatBucket,
  formatCompact,
  formatCount,
  formatDay,
  formatDuration,
  formatInstant,
  formatPercent,
  formatUsd,
  moneyText,
  tokenCount,
} from '@/features/usage/lib/usage-format';
import { translator } from '../../../../support/render';

const en = translator('en') as never;
const pt = translator('pt-BR') as never;

/** The same text with the narrow and the plain no-break spaces of `Intl` read as spaces. */
function spaced(text: string): string {
  return text.replaceAll(' ', ' ').replaceAll(' ', ' ');
}

describe('money, as a person reads it — plan 16, D-01, S-81', () => {
  it('writes dollars in the active language', () => {
    expect(moneyText('1.230000', 'en', en)).toBe('$1.23');
    expect(spaced(moneyText('1.230000', 'pt-BR', pt))).toBe('US$ 1,23');
    expect(moneyText('1234.5', 'en', en)).toBe('$1,234.50');
  });

  it('says "< $0.01" for a real spend below a cent, never "$0.00" — S-81', () => {
    expect(moneyText('0.004000', 'en', en)).toBe('< $0.01');
    expect(spaced(moneyText('0.000001', 'pt-BR', pt))).toBe('< US$ 0,01');
    expect(moneyText('0.000000', 'en', en)).toBe('$0.00');
  });

  it('keeps up to four places below a dollar, two from a dollar up', () => {
    expect(formatUsd(0.0423, 'en')).toBe('$0.0423');
    expect(formatUsd(0.5, 'en')).toBe('$0.50');
    expect(formatUsd(12.3456, 'en')).toBe('$12.35');
  });

  it('says "not reported" for a cost no agent reported, never a zero', () => {
    expect(moneyText(null, 'en', en)).toBe('not reported by The agent');
    expect(moneyText('garbage', 'en', en)).toBe('not reported by The agent');
    expect(dollarsOf(null)).toBeNull();
    expect(dollarsOf('2.5')).toBe(2.5);
  });

  it('converts at the manual rate, labelled by the caller as an approximation — D-04', () => {
    const rate = { currency: 'BRL', value: '5.5', informedOn: '2026-09-01' };

    expect(approximateText('1.250000', rate, 'en')).toBe('R$6.88');
    expect(approximateText('1.25', null, 'en')).toBeNull();
    expect(approximateText(null, rate, 'en')).toBeNull();
    expect(approximateText('1.25', { ...rate, value: 'x' }, 'en')).toBeNull();
    expect(approximateText('1', { ...rate, currency: 'ZZ' }, 'en')).toBe('5.5 ZZ');
  });
});

describe('the numbers of the screen', () => {
  it('sums the tokens a person pays for, never reasoning or searches twice', () => {
    expect(
      tokenCount({
        inputTokens: 1,
        outputTokens: 2,
        cacheReadTokens: 3,
        cacheWriteTokens: 4,
        reasoningTokens: 100,
        webSearches: 100,
      }),
    ).toBe(10);
    expect(tokenCount({})).toBe(0);
  });

  it('writes counts, short counts and whole percents in the active language', () => {
    expect(formatCount(12_345, 'en')).toBe('12,345');
    expect(formatCount(12_345, 'pt-BR')).toBe('12.345');
    expect(formatCompact(12_345, 'en')).toBe('12.3K');
    expect(formatPercent(82, 'en')).toBe('82%');
  });

  it('compares with the period before: "new" from nothing, never infinite — S-69', () => {
    expect(changeOf(5, 0)).toEqual({ kind: 'new' });
    expect(changeOf(0, 0)).toEqual({ kind: 'none' });
    expect(changeOf(15, 10)).toEqual({ kind: 'change', percent: 50 });
    expect(changeOf(5, 10)).toEqual({ kind: 'change', percent: -50 });
  });

  it('compares the cost when it is reported, the tokens otherwise', () => {
    const totals = {
      turns: 1,
      tokens: { inputTokens: 7 },
      costUsd: '2.000000',
      unknownCostTurns: 0,
    };

    expect(comparable(totals, true)).toBe(2);
    expect(comparable(totals, false)).toBe(7);
    expect(comparable({ ...totals, costUsd: null }, true)).toBe(0);
  });
});

describe('the days and the times of the screen', () => {
  it('reads a day as the calendar day it is, in no zone', () => {
    expect(formatDay('2026-09-24', 'en')).toBe('Sep 24');
    expect(formatBucket('2026-09-21', 'week', 'en')).toBe('Sep 21');
    expect(formatBucket('2026-09-01', 'month', 'en')).toBe('Sep 2026');
  });

  it('writes an instant in the user’s zone', () => {
    expect(spaced(formatInstant('2026-09-25T02:00:00.000Z', 'en', 'America/Sao_Paulo'))).toBe(
      'Sep 24, 2026, 11:00 PM',
    );
  });

  it('says how long a turn took in the unit that reads best', () => {
    expect(formatDuration(450, 'en')).toBe('450 ms');
    expect(formatDuration(12_300, 'en')).toBe('12.3 sec');
    expect(formatDuration(150_000, 'en')).toBe('2.5 min');
  });
});
