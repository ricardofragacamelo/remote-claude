import { describe, expect, it } from 'vitest';

import {
  BREAKDOWN_DEFAULT_LIMIT,
  breakdownQuerySchema,
  exportQuerySchema,
  settingsBodySchema,
  summaryQuerySchema,
  timeseriesQuerySchema,
  UsageQueryPipe,
} from '@adapter/inbound/http/usage/usage.dto';
import { InputValidationError } from '@shared/errors/input-validation.error';

/** What the pipe refused, field by field — or a failure when it let [value] through. */
function refusalOf<
  T extends { readonly from?: string | undefined; readonly to?: string | undefined },
>(pipe: UsageQueryPipe<T>, value: unknown): readonly string[] {
  try {
    pipe.transform(value);
  } catch (error) {
    expect(error).toBeInstanceOf(InputValidationError);
    return (error as InputValidationError).details.map((detail) => detail.field);
  }
  throw new Error('the pipe let an invalid query through');
}

const VALID_RATE = { currency: 'BRL', value: '5.123456', informedOn: '2026-11-29' };

describe('UsageQueryPipe — every problem of a query at once — S-37', () => {
  it('reports a malformed day, an unknown zone and an invalid granularity in one error', () => {
    const pipe = new UsageQueryPipe(timeseriesQuerySchema);

    const fields = refusalOf(pipe, {
      from: '2026-02-30',
      to: '2026-13-01',
      tz: 'Mars/Olympus',
      granularity: 'hour',
    });

    expect([...fields].sort()).toEqual(['from', 'granularity', 'to', 'tz']);
  });

  it('reports a period out of order, alone, with its own rule', () => {
    const pipe = new UsageQueryPipe(summaryQuerySchema);

    expect(() => pipe.transform({ from: '2026-11-30', to: '2026-11-01' })).toThrow(
      expect.objectContaining({ details: [{ field: 'from', rule: 'periodOutOfOrder' }] }) as Error,
    );
  });

  it('reports the period out of order together with every other invalid field', () => {
    const pipe = new UsageQueryPipe(timeseriesQuerySchema);

    const fields = refusalOf(pipe, {
      from: '2026-11-30',
      to: '2026-11-01',
      tz: 'Nowhere/Land',
      granularity: 'year',
    });

    expect([...fields].sort()).toEqual(['from', 'granularity', 'tz']);
  });

  it('names the path of an invalid element of a list', () => {
    const pipe = new UsageQueryPipe(summaryQuerySchema);

    expect(refusalOf(pipe, { model: ['opus', ''] })).toEqual(['model.1']);
  });

  it('accepts the same day as both ends of the period', () => {
    const pipe = new UsageQueryPipe(summaryQuerySchema);

    expect(pipe.transform({ from: '2026-11-29', to: '2026-11-29' })).toEqual({
      from: '2026-11-29',
      to: '2026-11-29',
    });
  });

  it('accepts a query with no parameters at all, and one that is not even there', () => {
    const pipe = new UsageQueryPipe(summaryQuerySchema);

    expect(pipe.transform({})).toEqual({});
    expect(refusalOf(pipe, undefined)).toEqual(['']);
  });

  it('ignores an end that is not text when checking the order', () => {
    const pipe = new UsageQueryPipe(summaryQuerySchema);

    expect(refusalOf(pipe, { from: '2026-11-30', to: 5 })).toEqual(['to']);
  });

  it('fills the defaults of a breakdown: sort by cost, descending, fifty rows', () => {
    const pipe = new UsageQueryPipe(breakdownQuerySchema);

    expect(pipe.transform({ dimension: 'folder' })).toEqual({
      dimension: 'folder',
      sort: 'cost',
      order: 'desc',
      limit: BREAKDOWN_DEFAULT_LIMIT,
    });
    expect(BREAKDOWN_DEFAULT_LIMIT).toBe(50);
  });

  it('reads the limit of a breakdown from the text of the query', () => {
    const pipe = new UsageQueryPipe(breakdownQuerySchema);

    expect(pipe.transform({ dimension: 'model', limit: '200' }).limit).toBe(200);
    expect(refusalOf(pipe, { dimension: 'model', limit: '201' })).toEqual(['limit']);
    expect(refusalOf(pipe, { dimension: 'model', limit: '0' })).toEqual(['limit']);
  });

  it('turns a single model into a list, and keeps a list as it is', () => {
    const pipe = new UsageQueryPipe(summaryQuerySchema);

    expect(pipe.transform({ model: 'opus' }).model).toEqual(['opus']);
    expect(pipe.transform({ model: ['opus', 'sonnet'] }).model).toEqual(['opus', 'sonnet']);
  });

  it('exports at the level of the turn unless told otherwise', () => {
    const pipe = new UsageQueryPipe(exportQuerySchema);

    expect(pipe.transform({}).level).toBe('turn');
    expect(pipe.transform({ level: 'day' }).level).toBe('day');
  });
});

describe('settingsBodySchema — the manual rate — S-65', () => {
  it.each([
    ['zero', '0'],
    ['zero with decimals', '0.000000'],
    ['negative', '-1'],
    ['more than six decimals', '1.1234567'],
    ['not a number', 'abc'],
  ])('refuses a rate that is %s', (_case, value) => {
    const parsed = settingsBodySchema.safeParse({
      timeZone: 'UTC',
      rate: { ...VALID_RATE, value },
    });

    expect(parsed.success).toBe(false);
  });

  it('accepts a positive rate with six decimals', () => {
    expect(settingsBodySchema.parse({ timeZone: 'UTC', rate: VALID_RATE })).toEqual({
      timeZone: 'UTC',
      rate: VALID_RATE,
    });
  });

  it('accepts no rate at all', () => {
    expect(settingsBodySchema.parse({ timeZone: 'UTC', rate: null }).rate).toBeNull();
  });

  it('refuses a currency that is not three capitals, a day that does not exist and a stray field', () => {
    const refused = [
      { timeZone: 'UTC', rate: { ...VALID_RATE, currency: 'brl' } },
      { timeZone: 'UTC', rate: { ...VALID_RATE, informedOn: '2026-02-30' } },
      { timeZone: 'UTC', rate: null, extra: true },
    ];

    expect(refused.map((body) => settingsBodySchema.safeParse(body).success)).toEqual([
      false,
      false,
      false,
    ]);
  });
});
