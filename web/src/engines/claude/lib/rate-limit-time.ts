/** An instant as an hour of the day in `timeZone` — "14:05" — for "seen at" (plan 16, B-21). */
export function clockTime(iso: string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone }).format(Date.parse(iso));
}

/** An instant as a day and an hour in `timeZone` — when a window resets, in absolute terms. */
export function dayAndTime(iso: string, locale: string, timeZone: string): string {
  const format = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  });

  return format.format(Date.parse(iso));
}
