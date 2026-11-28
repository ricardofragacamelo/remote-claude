import { describe, expect, it } from 'vitest';

import {
  DatabaseHealthCheck,
  MigrationsHealthCheck,
} from '@adapter/outbound/health/database.check';
import {
  EVENT_LOOP_DELAY_WARN_MS,
  HEAP_WARN_RATIO,
  millisOf,
  nodeProcessReader,
  ProcessHealthCheck,
} from '@adapter/outbound/health/process.check';
import type { ProcessReading } from '@adapter/outbound/health/process.check';

const READING: ProcessReading = {
  version: '1.2.3',
  node: '24.1.0',
  uptimeSeconds: 120,
  pid: 4242,
  rssBytes: 100,
  heapUsedBytes: 10,
  heapLimitBytes: 100,
  eventLoopDelayMs: 5,
};

describe('the process — plan 18, B-25', () => {
  it('is ok with its versions for everybody, and the pid and memory for the operator', async () => {
    const outcome = await new ProcessHealthCheck(() => READING).run();

    expect(outcome).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.process',
      params: { version: '1.2.3', node: '24.1.0' },
      details: { version: '1.2.3', node: '24.1.0', uptimeSeconds: 120 },
      operator: {
        details: {
          pid: 4242,
          rssBytes: 100,
          heapUsedBytes: 10,
          heapLimitBytes: 100,
          eventLoopDelayMs: 5,
        },
      },
    });
  });

  it.each<[string, Partial<ProcessReading>, string]>([
    ['at the delay limit', { eventLoopDelayMs: EVENT_LOOP_DELAY_WARN_MS }, 'ok'],
    ['above the delay limit', { eventLoopDelayMs: EVENT_LOOP_DELAY_WARN_MS + 1 }, 'warn'],
    ['at the heap limit', { heapUsedBytes: 100 * HEAP_WARN_RATIO }, 'ok'],
    ['above the heap limit', { heapUsedBytes: 100 * HEAP_WARN_RATIO + 1 }, 'warn'],
  ])('%s is %s', async (_, change, status) => {
    const outcome = await new ProcessHealthCheck(() => ({ ...READING, ...change })).run();

    expect(outcome.status).toBe(status);
    expect(outcome.messageKey).toBe(
      status === 'ok' ? 'diagnostics.check.process' : 'diagnostics.check.processStrained',
    );
  });

  it('reads the real process', () => {
    const reading = nodeProcessReader()();

    expect(reading.node).toBe(process.versions.node);
    expect(reading.pid).toBe(process.pid);
    expect(reading.heapLimitBytes).toBeGreaterThan(0);
    expect(reading.eventLoopDelayMs).toBeGreaterThanOrEqual(0);
    expect(reading.version).toMatch(/\d+\.\d+\.\d+|unknown/);
  });

  it('says unknown when the backend’s manifest has no version, and 0 ms before any sample', () => {
    expect(nodeProcessReader(null)().version).toBe('unknown');
    expect(millisOf(Number.NaN)).toBe(0);
    expect(millisOf(2_500_000)).toBe(2.5);
  });
});

describe('the database — plan 18, B-25', () => {
  it('is ok when SELECT 1 answers, and fails with its reason when not — S-90', async () => {
    expect(
      await new DatabaseHealthCheck({ isReachable: () => Promise.resolve(true) }).run(),
    ).toEqual({ status: 'ok', messageKey: 'diagnostics.check.database' });
    expect(
      await new DatabaseHealthCheck({ isReachable: () => Promise.resolve(false) }).run(),
    ).toEqual({ status: 'fail', reason: 'HEALTH_DATABASE_UNREACHABLE' });
  });
});

describe('the migrations — plan 18, B-25', () => {
  const ledger = (known: readonly string[], applied: readonly string[]) => ({
    read: () => Promise.resolve({ known, applied }),
  });

  it('is ok when the database has exactly what the code knows', async () => {
    expect(
      await new MigrationsHealthCheck(ledger(['0001', '0002'], ['0001', '0002'])).run(),
    ).toEqual({ status: 'ok', messageKey: 'diagnostics.check.migrations', params: { count: 2 } });
  });

  it('names what the database still lacks — S-91', async () => {
    expect(
      await new MigrationsHealthCheck(ledger(['0001', '0002', '0003'], ['0001'])).run(),
    ).toEqual({
      status: 'fail',
      reason: 'HEALTH_MIGRATIONS_PENDING',
      params: { count: 2, names: '0002, 0003' },
    });
  });

  it('names what the code does not know: the backend is older than the database — S-92', async () => {
    expect(await new MigrationsHealthCheck(ledger(['0001'], ['0001', '0099'])).run()).toEqual({
      status: 'fail',
      reason: 'HEALTH_MIGRATIONS_AHEAD',
      params: { count: 1, names: '0099' },
    });
  });

  it('names ten at most, and counts them all', async () => {
    const known = Array.from({ length: 12 }, (_, index) => String(index).padStart(4, '0'));
    const outcome = await new MigrationsHealthCheck(ledger(known, [])).run();

    expect(outcome.params).toMatchObject({ count: 12 });
    expect(String(outcome.params?.['names']).split(', ')).toHaveLength(10);
  });
});
