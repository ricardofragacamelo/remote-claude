import { logger } from '@/shared/logging/logger';

/** The IANA zone of the browser — the one a person reads times in. */
export function viewerZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * An instant as a person reads it — the date and the time of day, in [locale] and in [timeZone]
 * (the browser's when absent). An instant that does not parse is said as it came, never "Invalid
 * Date".
 */
export function formatMoment(iso: string, locale: string, timeZone?: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...(timeZone === undefined ? {} : { timeZone }),
  }).format(at);
}

/** The offset of [zone] at [at] (`GMT-03:00`), or `null` for a name this browser does not know. */
function offsetOf(zone: string, at: Date): string | null {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }).format(
      at,
    );
  } catch (error) {
    logger.warn({ op: 'moment.zone', zone, err: String(error) }, 'unknown time zone');
    return null;
  }
}

/**
 * The time of [iso] in [zone], when [zone] reads it differently from the person — another offset at
 * that instant —, or `null`: the same clock, a zone this browser does not know, an instant that
 * does not parse.
 */
export function otherZoneTime(
  iso: string,
  zone: string,
  locale: string,
  reader: string = viewerZone(),
): string | null {
  const at = new Date(iso);
  if (zone === reader || Number.isNaN(at.getTime())) {
    return null;
  }
  const theirs = offsetOf(zone, at);
  if (theirs === null || theirs === offsetOf(reader, at)) {
    return null;
  }
  return formatMoment(iso, locale, zone);
}
