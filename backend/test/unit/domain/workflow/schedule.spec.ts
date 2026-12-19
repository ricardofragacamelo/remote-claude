import { describe, expect, it } from 'vitest';

import {
  ianaZone,
  maxFiresPerHour,
  nextFireAfter,
  parseSchedule,
  scheduleWhereProblems,
  validateSemantics,
  WHERE_SHORTCUTS,
} from '@domain/workflow';
import type { Schedule } from '@domain/workflow';
import { cronerNextFire } from '@adapter/outbound/workflow/croner-next-fire';
import {
  CEILINGS,
  definitionOf,
  snapshot,
  workflowText,
} from '../../../support/workflow/workflows';

/** [cron] in [timezone], ready — or the test fails where it was written. */
function schedule(cron: string, timezone: string): Schedule {
  const reading = parseSchedule(cron, timezone, 'UTC');
  if (reading.kind !== 'valid') {
    throw new Error(`${cron} in ${timezone} was refused: ${reading.reason}`);
  }
  return reading.schedule;
}

/** The next [count] times of [cron] in [timezone] after [from], as ISO instants. */
function times(cron: string, timezone: string, from: string, count = 1): string[] {
  const read = schedule(cron, timezone);
  const found: string[] = [];
  let at = new Date(from);
  for (let index = 0; index < count; index += 1) {
    const next = nextFireAfter(read, at, cronerNextFire);
    if (next === null) {
      break;
    }
    found.push(next.toISOString());
    at = next;
  }
  return found;
}

/** The errors the validation finds in a workflow with this trigger and these limits. */
function errorsOf(trigger: string, limits = '', ceilings = CEILINGS) {
  const text = workflowText(
    `${limits}steps:\n  tell:\n    action: notify\n    message: "hi"`,
    `trigger: ${trigger}`,
  );
  return validateSemantics(
    definitionOf(text, ceilings).definition,
    snapshot({ ceilings }),
  ).errors.map((issue) => [issue.path.join('.'), issue.messageKey, issue.params]);
}

describe('reading a schedule — plan 37, B-11, D-13', () => {
  it('reads five plain fields and the zone as the platform names it', () => {
    expect(parseSchedule(' 0 9 * * 1-5 ', 'america/sao_paulo', 'UTC')).toEqual({
      kind: 'valid',
      schedule: { cron: '0 9 * * 1-5', timezone: 'America/Sao_Paulo' },
    });
    for (const cron of ['*/15 * * * *', '5,35 8-18/2 1,15 1-12/3 0,7', '5/20 * * * *']) {
      expect(parseSchedule(cron, 'UTC', 'UTC').kind, cron).toBe('valid');
    }
  });

  it('refuses six fields, a field out of its range, and a zone that is not IANA — S-69', () => {
    const refusal = (cron: unknown, timezone: unknown = 'UTC') => {
      const reading = parseSchedule(cron, timezone, 'UTC');
      return reading.kind === 'invalid' ? [reading.field, reading.reason] : null;
    };
    expect(refusal('0 0 9 * * *')).toEqual(['cron', 'fields']);
    expect(refusal('0 9 * *')).toEqual(['cron', 'fields']);
    expect(refusal('@daily')).toEqual(['cron', 'fields']);
    expect(refusal(42)).toEqual(['cron', 'fields']);
    expect(refusal('61 9 * * *')).toEqual(['cron', 'range']);
    expect(refusal('0 24 * * *')).toEqual(['cron', 'range']);
    expect(refusal('0 9 0 * *')).toEqual(['cron', 'range']);
    expect(refusal('0 9 * 13 *')).toEqual(['cron', 'range']);
    expect(refusal('0 9 * * 8')).toEqual(['cron', 'range']);
    expect(refusal('0 9-5 * * *')).toEqual(['cron', 'range']);
    expect(refusal('*/0 * * * *')).toEqual(['cron', 'range']);
    expect(refusal('0 9 * * MON')).toEqual(['cron', 'syntax']);
    expect(refusal('0 9 L * *')).toEqual(['cron', 'syntax']);
    expect(refusal('0 9 1,,2 * *')).toEqual(['cron', 'syntax']);
    expect(refusal('0 9 31 2 *')).toEqual(['cron', 'never']);
    expect(refusal('0 9 30,31 2 *')).toEqual(['cron', 'never']);
    expect(refusal('0 9 * * *', 'Mars/Base')).toEqual(['timezone', 'zone']);
    expect(refusal('0 9 * * *', '+03:00')).toEqual(['timezone', 'zone']);
    expect(refusal('0 9 * * *', 'UTC-3')).toEqual(['timezone', 'zone']);
  });

  it('takes the 29th of February, and the 31st when another weekday is named too', () => {
    expect(parseSchedule('0 9 29 2 *', 'UTC', 'UTC').kind).toBe('valid');
    expect(parseSchedule('0 9 31 2 1', 'UTC', 'UTC').kind).toBe('valid');
    expect(parseSchedule('0 9 31 1,2 *', 'UTC', 'UTC').kind).toBe('valid');
  });

  it('reads an empty zone in the server’s — S-115', () => {
    for (const empty of [undefined, null, '', '   ']) {
      expect(parseSchedule('0 9 * * *', empty, 'Europe/Berlin')).toEqual({
        kind: 'valid',
        schedule: { cron: '0 9 * * *', timezone: 'Europe/Berlin' },
      });
    }
    // The same cron, the server's zone in force at reading, computes in that zone.
    expect(times('0 9 * * *', 'Europe/Berlin', '2026-12-18T00:00:00Z')).toEqual([
      '2026-12-18T08:00:00.000Z',
    ]);
  });

  it('names the IANA zone, and nothing else', () => {
    expect(ianaZone('UTC')).toBe('UTC');
    expect(ianaZone('Etc/GMT+3')).toBe('Etc/GMT+3');
    expect(ianaZone('GMT+3')).toBeNull();
    expect(ianaZone('-0300')).toBeNull();
    expect(ianaZone('Nowhere/Land')).toBeNull();
  });
});

describe('the next time — plan 37, B-11', () => {
  it('gives Monday 9h in São Paulo from a Friday at 10h — S-68', () => {
    // Friday 2026-12-18, 10:00 in São Paulo (UTC-3).
    expect(times('0 9 * * 1-5', 'America/Sao_Paulo', '2026-12-18T13:00:00Z')).toEqual([
      '2026-12-21T12:00:00.000Z',
    ]);
  });

  it('gives the following time when asked at the instant of one — S-70', () => {
    expect(times('0 9 * * *', 'UTC', '2026-12-18T09:00:00Z')).toEqual(['2026-12-19T09:00:00.000Z']);
  });

  it('fires a time the clock skips at the first valid instant after it, once — S-71', () => {
    // New York, 2026-03-08: 02:00 becomes 03:00, so 02:30 never happens.
    expect(times('30 2 * * *', 'America/New_York', '2026-03-07T12:00:00Z', 3)).toEqual([
      '2026-03-08T07:00:00.000Z',
      '2026-03-09T06:30:00.000Z',
      '2026-03-10T06:30:00.000Z',
    ]);
    // Berlin, 2026-03-29: 02:00 becomes 03:00.
    expect(times('30 2 * * *', 'Europe/Berlin', '2026-03-28T12:00:00Z', 2)).toEqual([
      '2026-03-29T01:00:00.000Z',
      '2026-03-30T00:30:00.000Z',
    ]);
  });

  it('fires a time the clock repeats once, the first time — S-72', () => {
    // New York, 2026-11-01: 02:00 goes back to 01:00, so 01:30 happens twice.
    expect(times('30 1 * * *', 'America/New_York', '2026-10-31T12:00:00Z', 2)).toEqual([
      '2026-11-01T05:30:00.000Z',
      '2026-11-02T06:30:00.000Z',
    ]);
    // Berlin, 2026-10-25: 03:00 goes back to 02:00, so 02:30 happens twice.
    expect(times('30 2 * * *', 'Europe/Berlin', '2026-10-24T12:00:00Z', 2)).toEqual([
      '2026-10-25T00:30:00.000Z',
      '2026-10-26T01:30:00.000Z',
    ]);
  });

  it('agrees with every mode the editor’s schedule builder writes (ADR-035)', () => {
    const from = '2026-12-18T13:07:00Z'; // a Friday
    expect(times('*/15 * * * *', 'UTC', from, 2)).toEqual([
      '2026-12-18T13:15:00.000Z',
      '2026-12-18T13:30:00.000Z',
    ]);
    expect(times('5 * * * *', 'UTC', from)).toEqual(['2026-12-18T14:05:00.000Z']);
    expect(times('30 8 * * *', 'UTC', from)).toEqual(['2026-12-19T08:30:00.000Z']);
    expect(times('30 8 * * 1-5', 'UTC', from)).toEqual(['2026-12-21T08:30:00.000Z']);
    expect(times('0 9 * * 0,3', 'UTC', from, 2)).toEqual([
      '2026-12-20T09:00:00.000Z',
      '2026-12-23T09:00:00.000Z',
    ]);
    expect(times('0 9 15 * *', 'UTC', from)).toEqual(['2027-01-15T09:00:00.000Z']);
  });
});

describe('how often a schedule fires — plan 37, B-11, D-15', () => {
  it('counts the minutes of an hour, and none for a cron it cannot read', () => {
    expect(maxFiresPerHour('*/6 * * * *')).toBe(10);
    expect(maxFiresPerHour('*/5 9-17 * * 1-5')).toBe(12);
    expect(maxFiresPerHour('0,30 * * * *')).toBe(2);
    expect(maxFiresPerHour('0 9 * * *')).toBe(1);
    expect(maxFiresPerHour('nonsense')).toBe(0);
  });

  it('takes */6 under maxRunsPerHour 10, and refuses */5 — S-73', () => {
    const limits = 'limits:\n  maxRunsPerHour: 10\n';
    expect(errorsOf('{ on: schedule, cron: "*/6 * * * *" }', limits)).toEqual([]);
    expect(errorsOf('{ on: schedule, cron: "*/5 * * * *" }', limits)).toEqual([
      ['trigger.cron', 'workflow.error.scheduleTooFrequent', { perHour: 12, limit: 10 }],
    ]);
  });

  it('counts by the ceiling of the installation when the workflow asks for more — S-74', () => {
    const ceilings = { ...CEILINGS, maxRunsPerHour: 10 };
    const limits = 'limits:\n  maxRunsPerHour: 60\n';
    expect(errorsOf('{ on: schedule, cron: "*/6 * * * *" }', limits, ceilings)).toEqual([]);
    expect(errorsOf('{ on: schedule, cron: "*/5 * * * *" }', limits, ceilings)).toEqual([
      ['trigger.cron', 'workflow.error.scheduleTooFrequent', { perHour: 12, limit: 10 }],
    ]);
  });
});

describe('a schedule in the validation — plan 37, B-11', () => {
  it('points scheduleInvalid at the field, with why — S-69', () => {
    expect(errorsOf('{ on: schedule, cron: "0 0 9 * * *" }')).toEqual([
      ['trigger.cron', 'workflow.error.scheduleInvalid', { field: 'cron', reason: 'fields' }],
    ]);
    expect(errorsOf('{ on: schedule, cron: "0 9 * * *", timezone: "Mars/Base" }')).toEqual([
      ['trigger.timezone', 'workflow.error.scheduleInvalid', { field: 'timezone', reason: 'zone' }],
    ]);
    expect(errorsOf('{ on: schedule, cron: "0 9 * * *" }')).toEqual([]);
  });

  it('takes a where over firedAt, and refuses one of a session or a folder — S-75', () => {
    expect(
      errorsOf('{ on: schedule, cron: "0 9 * * *", where: { firedAt: { startsWith: "2026" } } }'),
    ).toEqual([]);
    expect(
      errorsOf(
        '{ on: schedule, cron: "0 9 * * *", where: { workspace: "/srv", session.workspace: { equals: "/srv" }, any: [{ firedAt: { contains: "T09" } }, { kind: { equals: "x" } }] } }',
      ),
    ).toEqual([
      ['trigger.where.workspace', 'workflow.error.scheduleWhere', { path: 'workspace' }],
      [
        'trigger.where.session.workspace',
        'workflow.error.scheduleWhere',
        { path: 'session.workspace' },
      ],
      ['trigger.where.kind', 'workflow.error.scheduleWhere', { path: 'kind' }],
    ]);
  });

  it('lists what a where may not read, shortcuts first', () => {
    expect(
      scheduleWhereProblems({ 'session.origin': 'web', firedAt: { equals: 'x' } }, WHERE_SHORTCUTS),
    ).toEqual(['session.origin']);
    expect(scheduleWhereProblems({ not: { turn: { equals: 1 } } }, WHERE_SHORTCUTS)).toEqual([
      'turn',
    ]);
  });
});
