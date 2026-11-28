import { describe, expect, it } from 'vitest';

import {
  LOG_BUFFER_SHORT_WINDOW_MS,
  LogBufferHealthCheck,
  LogLevelHealthCheck,
} from '@adapter/outbound/health/log.checks';
import type { LogBufferStats } from '@application/diagnostics';
import type { LogLevelState } from '@remote-claude/contracts';
import { FixedClock } from '../../../../support/fakes/fixed-clock';

const NOW = new Date('2026-11-28T12:00:00.000Z');
const STARTED = new Date('2026-11-28T08:00:00.000Z');

function stats(change: Partial<LogBufferStats> = {}): LogBufferStats {
  return {
    enabled: true,
    bytes: 1_000,
    lines: 10,
    oldestAt: STARTED,
    startedAt: STARTED,
    evicted: 0,
    lastSeq: 10,
    ...change,
  };
}

const buffer = (change: Partial<LogBufferStats> = {}, failures = 0) =>
  new LogBufferHealthCheck({ stats: () => stats(change) }, { failures }, new FixedClock(NOW));

describe('the buffer of the log — plan 18, B-25', () => {
  it('is ok with the window it holds, the numbers for the operator', async () => {
    expect(await buffer().run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.logBuffer',
      params: { minutes: 240, failures: 0 },
      operator: {
        details: {
          bytes: 1_000,
          lines: 10,
          evicted: 0,
          failures: 0,
          oldestAt: STARTED.toISOString(),
          startedAt: STARTED.toISOString(),
        },
      },
    });
  });

  it('warns when it lets lines go with less than the short window held — S-98', async () => {
    const short = new Date(NOW.getTime() - LOG_BUFFER_SHORT_WINDOW_MS + 60_000);

    expect(await buffer({ evicted: 5, oldestAt: short }).run()).toMatchObject({
      status: 'warn',
      reason: 'HEALTH_LOG_BUFFER_EVICTING',
      params: { minutes: 14 },
    });
  });

  it('is ok while evicting with the window long enough — S-98', async () => {
    const long = new Date(NOW.getTime() - LOG_BUFFER_SHORT_WINDOW_MS);

    expect((await buffer({ evicted: 5, oldestAt: long }).run()).status).toBe('ok');
  });

  it('counts the lines the tee could not hand it, and warns of them — S-24', async () => {
    expect(await buffer({}, 3).run()).toMatchObject({
      status: 'warn',
      messageKey: 'diagnostics.check.logBufferFailures',
      params: { failures: 3 },
      operator: { details: { failures: 3 } },
    });
  });

  it('holds no window while empty', async () => {
    expect((await buffer({ oldestAt: null, evicted: 1 }).run()).status).toBe('warn');
    expect((await buffer({ oldestAt: null }).run()).params).toMatchObject({ minutes: 0 });
  });

  it('is skipped when switched off', async () => {
    expect(await buffer({ enabled: false }).run()).toEqual({
      status: 'skipped',
      messageKey: 'diagnostics.check.logBufferOff',
    });
  });
});

describe('the level of the log — plan 18, B-25, D-06', () => {
  const level = (state: LogLevelState, minutes = 60) =>
    new LogLevelHealthCheck({ state: () => state }, new FixedClock(NOW), minutes);
  const raisedFor = (ms: number): LogLevelState => ({
    current: 'debug',
    configured: 'info',
    elevatedSince: new Date(NOW.getTime() - ms).toISOString(),
    changedBy: 'auth|operator',
  });

  it('is ok at the configured level', async () => {
    expect(
      await level({
        current: 'info',
        configured: 'info',
        elevatedSince: null,
        changedBy: null,
      }).run(),
    ).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.logLevel',
      params: { level: 'info' },
    });
  });

  it('warns past the threshold, with since when and — for the operator — who — S-133', async () => {
    const outcome = await level(raisedFor(60 * 60_000 + 1)).run();

    expect(outcome).toMatchObject({
      status: 'warn',
      reason: 'HEALTH_LOG_LEVEL_ELEVATED',
      params: { level: 'debug', configured: 'info', minutes: 60 },
      details: { since: new Date(NOW.getTime() - 60 * 60_000 - 1).toISOString() },
      operator: { params: { by: 'auth|operator' }, details: { by: 'auth|operator' } },
    });
  });

  it('is ok a minute below the threshold, and at it — S-133', async () => {
    expect(await level(raisedFor(59 * 60_000)).run()).toMatchObject({
      status: 'ok',
      messageKey: 'diagnostics.check.logLevelRaised',
      params: { minutes: 59 },
    });
    expect((await level(raisedFor(60 * 60_000)).run()).status).toBe('ok');
  });

  it('follows the configured threshold', async () => {
    expect((await level(raisedFor(6 * 60_000), 5).run()).status).toBe('warn');
  });

  it('names nobody when nobody is recorded', async () => {
    const outcome = await level({ ...raisedFor(120 * 60_000), changedBy: null }).run();

    expect(outcome.operator).toEqual({ params: { by: '' }, details: { by: null } });
  });
});
