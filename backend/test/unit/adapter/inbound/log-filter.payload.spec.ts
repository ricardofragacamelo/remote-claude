import { describe, expect, it } from 'vitest';

import { logFilterSchema, toLogFilter } from '@adapter/inbound/log-filter.payload';

describe('the filter of the log on the wire — plan 18, B-04', () => {
  it('takes the levels as a list over the socket, and as `a,b` in a query string', () => {
    expect(logFilterSchema.parse({ levels: ['warn', 'error'] }).levels).toEqual(['warn', 'error']);
    expect(logFilterSchema.parse({ levels: 'warn,error' }).levels).toEqual(['warn', 'error']);
  });

  it('becomes the domain’s filter, its period as instants, with nothing left undefined', () => {
    expect(
      toLogFilter(
        logFilterSchema.parse({
          level: 'warn',
          from: '2026-11-28T10:00:00+01:00',
          to: '2026-11-28T10:00:00Z',
        }),
      ),
    ).toEqual({
      level: 'warn',
      from: new Date('2026-11-28T09:00:00.000Z'),
      to: new Date('2026-11-28T10:00:00.000Z'),
    });
    expect(toLogFilter({ module: undefined })).toEqual({});
  });

  it.each([
    [{ levels: [] }],
    [{ levels: 'warn,loud' }],
    [{ q: 'x'.repeat(201) }],
    [{ from: '2026-11-28T10:00:00Z', to: '2026-11-28T09:00:00Z' }],
    [{ module: '' }],
  ])('refuses %j', (filter) => {
    expect(logFilterSchema.safeParse(filter).success).toBe(false);
  });
});
