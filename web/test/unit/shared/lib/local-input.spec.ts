import { describe, expect, it } from 'vitest';

import { localInputOf } from '@/shared/lib/local-input';

/** An instant as the value of a local date or date-time input. */
describe('localInputOf', () => {
  it('is empty for no instant, and for one that does not parse', () => {
    expect(localInputOf(undefined, 16)).toBe('');
    expect(localInputOf('not a date', 16)).toBe('');
  });

  it('writes the instant in the zone of this browser, as long as the input asks', () => {
    const iso = '2026-12-05T10:30:00.000Z';
    const instant = new Date(iso);
    const local = new Date(instant.getTime() - instant.getTimezoneOffset() * 60_000).toISOString();

    expect(localInputOf(iso, 16)).toBe(local.slice(0, 16));
    expect(localInputOf(iso, 10)).toBe(local.slice(0, 10));
  });
});
