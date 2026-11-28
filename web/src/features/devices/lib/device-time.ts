import { agoFrom, untilFrom } from '@/shared/lib/relative-time';

/** An instant in full, in the reader's language — what a tooltip and the detail say. */
export function instantOf(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

/** How long ago `iso` was, at `now` — "3 min ago", "há 3 min". */
export function agoOf(iso: string, now: number, locale: string): string {
  return agoFrom(iso, new Date(now), locale);
}

/** How long until `iso`, at `now` — "in 6 days", "em 6 dias". */
export function untilOf(iso: string, now: number, locale: string): string {
  return untilFrom(iso, new Date(now), locale);
}
