import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ResourceGaugeHealthCheck } from '@adapter/outbound/health/resource-gauge.check';
import { FolderWatchesGauge, TerminalsGauge } from '@adapter/outbound/health/resource.gauges';
import {
  AuditHealthCheck,
  DISK_FAIL_BYTES,
  DISK_WARN_BYTES,
  DiskHealthCheck,
  nodeDiskSpace,
  statfsOfNearest,
} from '@adapter/outbound/health/storage.checks';

const disk = (freeBytes: number) =>
  new DiskHealthCheck(
    { of: () => Promise.resolve({ freeBytes, totalBytes: 100 * 1024 ** 3 }) },
    '/var/checkpoints',
  );

describe('the disk of the checkpoints — plan 18, B-25', () => {
  it.each<[string, number, string]>([
    ['at the minimum', DISK_WARN_BYTES, 'ok'],
    ['a byte below the minimum', DISK_WARN_BYTES - 1, 'warn'],
    ['at the critical', DISK_FAIL_BYTES, 'warn'],
    ['a byte below the critical', DISK_FAIL_BYTES - 1, 'fail'],
  ])('%s is %s — S-99', async (_, freeBytes, status) => {
    const outcome = await disk(freeBytes).run();

    expect(outcome.status).toBe(status);
    expect(outcome.reason).toBe(status === 'ok' ? undefined : 'HEALTH_DISK_LOW');
    expect(outcome.params).toEqual({ freeMegabytes: Math.floor(freeBytes / 1024 ** 2) });
    expect(outcome.operator?.details).toMatchObject({ directory: '/var/checkpoints' });
  });

  it('reads a real disk', async () => {
    const room = await nodeDiskSpace.of(mkdtempSync(path.join(tmpdir(), 'rc-disk-')));

    expect(room.totalBytes).toBeGreaterThan(0);
    expect(room.freeBytes).toBeGreaterThanOrEqual(0);
  });

  it('measures the nearest ancestor while the store is not created yet — D-69', async () => {
    const parent = mkdtempSync(path.join(tmpdir(), 'rc-disk-'));

    const room = await nodeDiskSpace.of(path.join(parent, 'not-yet', 'checkpoints'));

    expect(room.totalBytes).toBeGreaterThan(0);
  });

  it('still fails on an error that is not a missing directory', async () => {
    const parent = mkdtempSync(path.join(tmpdir(), 'rc-disk-'));
    const file = path.join(parent, 'a-file');
    writeFileSync(file, '');

    await expect(nodeDiskSpace.of(path.join(file, 'below'))).rejects.toMatchObject({
      code: 'ENOTDIR',
    });
  });

  it('gives up at the root rather than climbing forever', async () => {
    const missing = Object.assign(new Error('missing'), { code: 'ENOENT' });
    const asked: string[] = [];

    await expect(
      statfsOfNearest('/a/b', (at) => {
        asked.push(at);
        return Promise.reject(missing);
      }),
    ).rejects.toBe(missing);
    expect(asked).toEqual(['/a/b', '/a', '/']);
  });
});

describe('the retention of the trail — plan 18, B-25', () => {
  const audit = (enabled: boolean, last: { at: Date; failed: boolean } | null) =>
    new AuditHealthCheck({ status: () => ({ enabled, last }) });
  const at = new Date('2026-11-28T09:00:00.000Z');

  it('is skipped when the job is off', async () => {
    expect(await audit(false, null).run()).toEqual({
      status: 'skipped',
      messageKey: 'diagnostics.check.auditOff',
    });
  });

  it('is ok and says when it runs, before the first run', async () => {
    expect(await audit(true, null).run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.auditPending',
    });
  });

  it('is ok after a good run, and warns after a failed one', async () => {
    expect(await audit(true, { at, failed: false }).run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.audit',
      details: { lastRunAt: at.toISOString() },
    });
    expect(await audit(true, { at, failed: true }).run()).toEqual({
      status: 'warn',
      messageKey: 'diagnostics.check.auditFailed',
      details: { lastRunAt: at.toISOString() },
    });
  });
});

describe('what the installation holds open — plan 18, B-27, S-105', () => {
  it('counts the folders watched, with no ceiling for the installation', async () => {
    const check = new ResourceGaugeHealthCheck(new FolderWatchesGauge({ openWatchers: 4 }));

    expect(check.id).toBe('watchers');
    expect(check.available()).toBe(true);
    expect(await check.run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.watchers',
      params: { count: 4 },
      details: { count: 4 },
    });
  });

  it('counts the terminals against their ceiling, warns at it, and is absent while off', async () => {
    let users = true;
    let open = 19;
    const check = new ResourceGaugeHealthCheck(
      new TerminalsGauge(
        {
          get countTotal() {
            return open;
          },
          ceiling: 20,
        },
        { anyTerminalUsers: () => users },
      ),
    );

    expect(await check.run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.terminals',
      params: { count: 19, limit: 20 },
      details: { count: 19, limit: 20 },
    });
    open = 20;
    expect(await check.run()).toMatchObject({
      status: 'warn',
      messageKey: 'diagnostics.check.terminalsAtLimit',
    });
    expect(check.available()).toBe(true);
    users = false;
    expect(check.available()).toBe(false);
  });

  it('stays ok at a ceiling the gauge has no sentence for', async () => {
    const check = new ResourceGaugeHealthCheck({
      id: 'things',
      messageKey: 'diagnostics.check.watchers',
      available: () => true,
      count: () => 3,
      limit: () => 3,
    });

    expect((await check.run()).status).toBe('ok');
  });
});
