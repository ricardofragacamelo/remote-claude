import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  ExpirePendingDevicesUseCase,
  RevokeDeviceUseCase,
  RevokeInactiveDevicesUseCase,
} from '@application/auth';
import { DEVICE_SWEEP_INTERVAL_MS, DeviceExpiryJob } from '@infra/jobs/device-expiry.job';
import { aDevice, anApprovedDevice, registeredAt } from '../../../support/builders/device.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryDeviceRepository } from '../../../support/fakes/in-memory-device.repository';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { RecordingAuditEvents } from '../../../support/fakes/recording-audit-events';
import { RecordingLogger } from '../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const wellPast = new Date(registeredAt.getTime() + 30 * 24 * 60 * 60 * 1000);

let devices: InMemoryDeviceRepository;
let scheduler: ManualScheduler;
let logger: RecordingLogger;
let clock: FixedClock;

beforeEach(() => {
  devices = new InMemoryDeviceRepository();
  scheduler = new ManualScheduler();
  logger = new RecordingLogger();
  clock = new FixedClock(wellPast);
});

/** The trail of the job under test — what the inactive revocation writes to. */
let events: RecordingAuditEvents;

/**
 * The job, with the two halves of the sweep: the forgotten registrations, and — when `revokeAfterMs`
 * is given — the inactive devices (plan 17, B-14).
 */
function aJob(
  expire?: ExpirePendingDevicesUseCase,
  revokeAfterMs: number | null = null,
): DeviceExpiryJob {
  events = new RecordingAuditEvents();
  const trail = new RecordAuditEventUseCase(events, new SequentialIds());
  const context = { devices, trail, clock };
  const connections = { closeForDevice: () => 0, countForDevice: () => 0 };

  return new DeviceExpiryJob(
    expire ?? new ExpirePendingDevicesUseCase(context),
    new RevokeInactiveDevicesUseCase(
      context,
      new RevokeDeviceUseCase(context, connections),
      revokeAfterMs,
    ),
    scheduler,
    logger.logger,
  );
}

describe('DeviceExpiryJob', () => {
  it('arms itself on boot, at the sweep interval', () => {
    aJob().onApplicationBootstrap();

    expect(scheduler.delays).toEqual([DEVICE_SWEEP_INTERVAL_MS]);
  });

  it('sweeps when the interval passes, and arms the next sweep once it has finished', async () => {
    devices.seed(aDevice());
    aJob().onApplicationBootstrap();

    scheduler.fire();
    await vi.waitFor(() => {
      expect(scheduler.delays).toEqual([DEVICE_SWEEP_INTERVAL_MS, DEVICE_SWEEP_INTERVAL_MS]);
    });

    expect(devices.rows.size).toBe(0);
  });

  it('removes the forgotten registrations and says how many, at info', async () => {
    devices.seed(aDevice());

    await aJob().sweep();

    expect(devices.rows.size).toBe(0);
    expect(logger.withOp('device.expire')).toMatchObject([{ level: 'info', removed: 1 }]);
  });

  // Plan 17, B-14 · S-70: the same pass revokes the inactive devices, when configured.
  it('revokes an inactive device in the same pass, when configured, and counts it — S-70', async () => {
    devices.seed(anApprovedDevice());

    await aJob(undefined, 7 * 24 * 60 * 60 * 1000).sweep();

    expect([...devices.rows.values()].map((device) => device.status)).toEqual(['revoked']);
    expect(logger.withOp('device.expire')).toMatchObject([{ level: 'info', removed: 1 }]);
  });

  // Plan 17, S-69: off by default — the approved device stays.
  it('revokes nothing when the revocation is not configured — S-69', async () => {
    devices.seed(anApprovedDevice());

    await aJob().sweep();

    expect([...devices.rows.values()].map((device) => device.status)).toEqual(['approved']);
  });

  it('says nothing when there was nothing to remove — a quiet sweep is the normal one', async () => {
    await aJob().sweep();

    expect(logger.withOp('device.expire')).toHaveLength(0);
  });

  // A sweep that stopped for good after one bad hour is a sweep nobody notices has stopped.
  it('logs a failure at error and keeps running', async () => {
    const failing = {
      execute: () => Promise.reject(new Error('the database is away')),
    } as unknown as ExpirePendingDevicesUseCase;

    await aJob(failing).sweep();

    expect(logger.withOp('device.expire')).toMatchObject([{ level: 'error' }]);
  });

  it('stops for good once the module goes away', () => {
    const job = aJob();
    job.onApplicationBootstrap();

    job.onModuleDestroy();

    expect(scheduler.armed).toBe(0);
  });

  it('does not re-arm after it has been stopped', async () => {
    const job = aJob();
    job.onModuleDestroy();
    job.onApplicationBootstrap();

    await job.sweep();

    expect(scheduler.delays).toEqual([]);
  });
});
