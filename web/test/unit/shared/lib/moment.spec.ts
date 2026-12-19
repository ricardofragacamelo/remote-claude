import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatMoment, otherZoneTime, viewerZone } from '@/shared/lib/moment';
import { logger } from '@/shared/logging/logger';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('moments as a person reads them — plan 37, B-15, B-16', () => {
  it('names the browser’s zone', () => {
    expect(viewerZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it('says an instant with its date and time, in a zone when asked, and a broken one as it came', () => {
    const at = '2026-12-18T12:30:00.000Z';
    expect(formatMoment(at, 'en', 'UTC')).toBe(
      new Intl.DateTimeFormat('en', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(new Date(at)),
    );
    expect(formatMoment(at, 'pt-BR')).toBe(
      new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(at),
      ),
    );
    expect(formatMoment('not a time', 'en')).toBe('not a time');
  });

  it('gives the time in another zone only when it reads the clock differently — S-96', () => {
    const at = '2026-12-18T12:30:00.000Z';
    expect(otherZoneTime(at, 'America/Sao_Paulo', 'en', 'UTC')).toBe(
      formatMoment(at, 'en', 'America/Sao_Paulo'),
    );
    expect(otherZoneTime(at, 'UTC', 'en', 'UTC')).toBeNull();
    // Another name, the same clock at that instant.
    expect(otherZoneTime(at, 'Etc/UTC', 'en', 'UTC')).toBeNull();
    expect(otherZoneTime('broken', 'America/Sao_Paulo', 'en', 'UTC')).toBeNull();
  });

  it('logs a zone the browser does not know, and shows nothing beside the time', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    expect(otherZoneTime('2026-12-18T12:30:00.000Z', 'Mars/Olympus', 'en', 'UTC')).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ op: 'moment.zone', zone: 'Mars/Olympus' }),
      'unknown time zone',
    );
  });

  it('reads against the browser’s zone by default', () => {
    expect(otherZoneTime('2026-12-18T12:30:00.000Z', viewerZone(), 'en')).toBeNull();
  });
});
