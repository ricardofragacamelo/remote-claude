import { statfs } from 'node:fs/promises';

import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type { AuditPurgeStatus, DiskSpace, HealthCheck } from '@application/diagnostics';
import type { HealthOutcome } from '@domain/diagnostics';

/** Below this much free, a snapshot of the undo may be the one that does not fit (D-39). */
export const DISK_WARN_BYTES = 2 * 1024 ** 3;

/** Below this much free, saving a file is about to fail (D-39). */
export const DISK_FAIL_BYTES = 512 * 1024 ** 2;

/** The real disk, by `statfs`. */
export const nodeDiskSpace: DiskSpace = {
  of: async (directory) => {
    const stats = await statfs(directory);
    return { freeBytes: stats.bavail * stats.bsize, totalBytes: stats.blocks * stats.bsize };
  },
};

/**
 * `disk` (plan 18, B-25): the room left on the disk of the store of checkpoints (ADR-013) — below the
 * minimum `warn`, below the critical `fail`, both `HEALTH_DISK_LOW` (S-99). Where that directory is,
 * is the operator's.
 */
export class DiskHealthCheck implements HealthCheck {
  readonly id = 'disk';
  readonly category = 'resources';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(
    private readonly disk: DiskSpace,
    private readonly directory: string,
  ) {}

  async run(): Promise<HealthOutcome> {
    const { freeBytes, totalBytes } = await this.disk.of(this.directory);
    const parts = {
      params: { freeMegabytes: Math.floor(freeBytes / 1024 ** 2) },
      operator: { details: { directory: this.directory, freeBytes, totalBytes } },
    };

    if (freeBytes < DISK_FAIL_BYTES) {
      return { ...parts, status: 'fail', reason: 'HEALTH_DISK_LOW' };
    }
    if (freeBytes < DISK_WARN_BYTES) {
      return { ...parts, status: 'warn', reason: 'HEALTH_DISK_LOW' };
    }
    return { ...parts, status: 'ok', messageKey: 'diagnostics.check.disk' };
  }
}

/**
 * `audit` (plan 18, B-25): the retention job of the trail — off is `skipped`, not run yet since the
 * start is `ok` and says when it runs, a last run that failed is `warn`.
 */
export class AuditHealthCheck implements HealthCheck {
  readonly id = 'audit';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly purge: AuditPurgeStatus) {}

  run(): Promise<HealthOutcome> {
    const { enabled, last } = this.purge.status();

    if (!enabled) {
      return Promise.resolve({ status: 'skipped', messageKey: 'diagnostics.check.auditOff' });
    }
    if (last === null) {
      return Promise.resolve({ status: 'ok', messageKey: 'diagnostics.check.auditPending' });
    }

    const details = { lastRunAt: last.at.toISOString() };
    return Promise.resolve(
      last.failed
        ? { status: 'warn', messageKey: 'diagnostics.check.auditFailed', details }
        : { status: 'ok', messageKey: 'diagnostics.check.audit', details },
    );
  }
}
