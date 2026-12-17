import { beforeEach, describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { ReapTerminalsUseCase, TerminalEnder, TerminalRegistry } from '@application/terminal';
import type { TerminalHub } from '@infra/websocket/terminal-hub';
import { TerminalReaperJob } from '@infra/jobs/terminal-reaper.job';
import { aTerminal, STARTED_AT } from '../../../support/builders/terminal.builder';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalBroadcaster } from '../../../support/fakes/fake-terminal-broadcaster';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

const OWNER = UserId.create('auth|owner');
const GRACE_MS = 60_000;
const IDLE_MS = 1_800_000;
const TERMINAL = { detachGraceMs: GRACE_MS, idleTtlMs: IDLE_MS };

/** A `TerminalHub` stand-in exposing only what the job calls on it. */
function aHub(): TerminalHub & { forgotten: string[] } {
  const forgotten: string[] = [];
  return { forgotten, forget: (id: string) => forgotten.push(id) } as unknown as TerminalHub & {
    forgotten: string[];
  };
}

describe('TerminalReaperJob — plan 12, B-11', () => {
  let scheduler: ManualScheduler;
  let logger: RecordingLogger;
  let clock: FixedClock;
  let registry: TerminalRegistry;

  beforeEach(() => {
    scheduler = new ManualScheduler();
    logger = new RecordingLogger();
    clock = new FixedClock(STARTED_AT);
    registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  });

  function aJob(hub = aHub()): {
    job: TerminalReaperJob;
    hub: TerminalHub & { forgotten: string[] };
  } {
    const ender = new TerminalEnder(new FakeTerminalBroadcaster());
    const reap = new ReapTerminalsUseCase(registry, ender, clock, TERMINAL);
    return {
      job: new TerminalReaperJob(reap, hub, logger.logger, scheduler, TERMINAL),
      hub,
    };
  }

  it('arms itself on boot at a quarter of the shorter of grace and idle TTL', () => {
    aJob().job.onApplicationBootstrap();

    expect(scheduler.delays).toEqual([GRACE_MS / 4]);
  });

  it('ends a detached-past-grace terminal and logs it', () => {
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    terminal.detach(STARTED_AT);
    clock.advance(GRACE_MS);

    const { job } = aJob();

    expect(job.sweep()).toEqual({ viewerGone: 1, idleTimeout: 0, removed: 0 });
    expect(logger.withOp('terminal.reap')).toEqual([
      expect.objectContaining({ level: 'info', viewerGone: 1, idleTimeout: 0 }),
    ]);
  });

  it('forgets the hub side of a terminal the sweep removed', () => {
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.exitWith({ code: 0, signal: null, reason: 'closedByUser' });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    const { job, hub } = aJob();
    job.sweep();

    expect(hub.forgotten).toEqual([terminal.id.value]);
  });

  it('stays quiet when there is nothing to reap', () => {
    expect(aJob().job.sweep()).toEqual({ viewerGone: 0, idleTimeout: 0, removed: 0 });
    expect(logger.withOp('terminal.reap')).toEqual([]);
  });

  it('logs a failed pass and keeps going, instead of throwing', () => {
    const broken = {
      execute: () => {
        throw new Error('boom');
      },
    } as unknown as ReapTerminalsUseCase;
    const job = new TerminalReaperJob(broken, aHub(), logger.logger, scheduler, TERMINAL);

    expect(job.sweep()).toEqual({ viewerGone: 0, idleTimeout: 0, removed: 0 });
    expect(logger.withOp('terminal.reap')).toEqual([expect.objectContaining({ level: 'error' })]);
  });

  it('runs a pass when its time comes, and arms the next', async () => {
    const { job } = aJob();
    job.onApplicationBootstrap();

    scheduler.fire();
    await new Promise((resolve) => setImmediate(resolve));

    expect(scheduler.armed).toBe(1);
  });

  it('arms the next pass at the cadence of the deadlines in force — ADR-033, S-72', async () => {
    const terminal = { detachGraceMs: GRACE_MS, idleTtlMs: IDLE_MS };
    const ender = new TerminalEnder(new FakeTerminalBroadcaster());
    const reap = new ReapTerminalsUseCase(registry, ender, clock, terminal);
    const job = new TerminalReaperJob(reap, aHub(), logger.logger, scheduler, terminal);
    job.onApplicationBootstrap();

    terminal.detachGraceMs = 20_000;
    scheduler.fire();
    await new Promise((resolve) => setImmediate(resolve));

    expect(scheduler.delays).toEqual([GRACE_MS / 4, 5_000]);
  });
});
