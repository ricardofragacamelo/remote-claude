import type { TFunction } from 'i18next';

import { logger } from '@/shared/logging/logger';
import type { UsageGranularity } from './usage-search';
import type { UsageRate, UsageTokens, UsageTotals, UsageTurn } from '../types/usage';

/** A dollar amount of the contract — six places as a string — as a number, or `null` for none. */
export function dollarsOf(costUsd: string | null): number | null {
  if (costUsd === null) {
    return null;
  }

  const value = Number(costUsd);
  return Number.isFinite(value) ? value : null;
}

/**
 * Dollars as a person reads money in the active language (plan 16, D-01, S-81): `$1.23` in `en`,
 * `US$ 1,23` in `pt-BR`; two places from a dollar up, up to four below it, so a turn of a few
 * tenths of a cent still reads as something.
 */
export function formatUsd(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: value > 0 && value < 1 ? 4 : 2,
  }).format(value);
}

/**
 * A cost on screen: the amount, "< $0.01" for a real spend below a cent — never "$0.00", which
 * says nothing was spent (S-81) — or "not reported" when the agent reports no cost at all, never a
 * zero it did not say (B-15).
 */
export function moneyText(costUsd: string | null, locale: string, t: TFunction): string {
  const value = dollarsOf(costUsd);

  if (value === null) {
    return t('usage.money.notReported');
  }

  if (value > 0 && value < 0.01) {
    return t('usage.money.belowCent', { amount: formatUsd(0.01, locale) });
  }

  return formatUsd(value, locale);
}

/**
 * The same amount in the currency of the manual rate — an approximation, always labelled as one
 * (D-04) — or `null` when there is no rate, or nothing to convert.
 */
export function approximateText(
  costUsd: string | null,
  rate: UsageRate | null,
  locale: string,
): string | null {
  const value = dollarsOf(costUsd);
  const factor = rate === null ? Number.NaN : Number(rate.value);

  if (value === null || rate === null || !Number.isFinite(factor)) {
    return null;
  }

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: rate.currency,
      maximumFractionDigits: 2,
    }).format(value * factor);
  } catch (error) {
    // A code this browser does not know as a currency: the number and the code say the same.
    logger.debug(
      { op: 'usage.rate', currency: rate.currency, err: String(error) },
      'unknown currency',
    );
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value * factor)} ${rate.currency}`;
  }
}

/**
 * The tokens of a set of turns, as one number: input, output and both sides of the cache. Reasoning
 * is part of the output an engine reports, and a web search is not a token — neither is added again.
 */
export function tokenCount(tokens: UsageTokens): number {
  return (
    (tokens.inputTokens ?? 0) +
    (tokens.outputTokens ?? 0) +
    (tokens.cacheReadTokens ?? 0) +
    (tokens.cacheWriteTokens ?? 0)
  );
}

/** A count in the active language — `12,345` or `12.345`. */
export function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** A count in the short form an axis has room for — `12K`, `1,2 mi`. */
export function formatCompact(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(
    value,
  );
}

/** A whole percent (D-24) in the active language. */
export function formatPercent(percent: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
    percent / 100,
  );
}

/** How a period compares with the one before it. */
export type Change =
  | { readonly kind: 'none' }
  | { readonly kind: 'new' }
  | { readonly kind: 'change'; readonly percent: number };

/**
 * The change from `previous` to `current`: "new" when there was nothing before — never an infinite
 * percent, never `NaN` (S-69) —, nothing when both are zero, a whole percent otherwise.
 */
export function changeOf(current: number, previous: number): Change {
  if (previous === 0) {
    return current === 0 ? { kind: 'none' } : { kind: 'new' };
  }

  return { kind: 'change', percent: Math.round(((current - previous) / previous) * 100) };
}

/** The number a card compares: the cost when the agent reports one, the tokens otherwise. */
export function comparable(totals: UsageTotals, byCost: boolean): number {
  return byCost ? (dollarsOf(totals.costUsd) ?? 0) : tokenCount(totals.tokens);
}

/** A day of the period — `23 Sep`, `23 de set.` —, read as the calendar day it is, in no zone. */
export function formatDay(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(Date.parse(`${day}T00:00:00Z`));
}

/** The label of a bucket at its granularity: a day or a week by its first day, a month by name. */
export function formatBucket(start: string, granularity: UsageGranularity, locale: string): string {
  return granularity === 'month'
    ? new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
        Date.parse(`${start}T00:00:00Z`),
      )
    : formatDay(start, locale);
}

/** An instant, as a date and a time in `timeZone` — the user's zone, never the browser's guess. */
export function formatInstant(iso: string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(Date.parse(iso));
}

/** How long a turn took — milliseconds, seconds or minutes, whichever reads best. */
export function formatDuration(ms: number, locale: string): string {
  const [value, unit] =
    ms < 1_000
      ? [ms, 'millisecond']
      : ms < 60_000
        ? [ms / 1_000, 'second']
        : [ms / 60_000, 'minute'];

  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * The running sum of a detail's turns, oldest first — newest first is how they come: the cost of
 * each, or its tokens when there is no cost.
 */
export function runningSums(
  turns: readonly UsageTurn[],
  byCost: boolean,
): { readonly sums: readonly number[]; readonly total: number } {
  const sums: number[] = [];
  let total = 0;

  for (const turn of [...turns].reverse()) {
    total += byCost
      ? (dollarsOf(turn.costUsd) ?? 0)
      : turn.models.reduce((sum, model) => sum + tokenCount(model.tokens), 0);
    sums.push(total);
  }

  return { sums, total };
}
