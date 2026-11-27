import { describe, expect, it } from 'vitest';

import type { ShutdownSessionsUseCase } from '@application/session';
import type { ShutdownTerminalsUseCase } from '@application/terminal';
import { GracefulShutdown } from '@infra/lifecycle/graceful-shutdown';
import type { AppGateway } from '@infra/websocket/app.gateway';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

/** The halves, recording the order they were asked in. */
function halves(failed = 0): {
  steps: string[];
  gateway: AppGateway;
  sessions: ShutdownSessionsUseCase;
  terminals: ShutdownTerminalsUseCase;
  watches: { closeAll(): Promise<number> };
} {
  const steps: string[] = [];

  const watches = {
    closeAll: () => {
      steps.push('close watchers');
      return Promise.resolve(4);
    },
  };

  const gateway = {
    stopAccepting: () => steps.push('stop accepting'),
    closeAll: () => {
      steps.push('close sockets');
      return 3;
    },
  } as unknown as AppGateway;

  const sessions = {
    announce: () => {
      steps.push('announce sessions');
      return 2;
    },
    release: () => {
      steps.push('close subprocesses');
      return Promise.resolve({ closed: 2 - failed, failed });
    },
  } as unknown as ShutdownSessionsUseCase;

  const terminals = {
    announce: () => {
      steps.push('announce terminals');
      return 5;
    },
    release: () => {
      steps.push('close PTYs');
      return 5;
    },
  } as unknown as ShutdownTerminalsUseCase;

  return { steps, gateway, sessions, terminals, watches };
}

describe('GracefulShutdown — B-04, plan 12 · B-11', () => {
  it('keeps the order of the architecture: accept, announce, sockets and watchers, subprocesses — S-146', async () => {
    const { steps, gateway, sessions, terminals, watches } = halves();

    await new GracefulShutdown(
      gateway,
      sessions,
      terminals,
      new RecordingLogger().logger,
      watches,
    ).onModuleDestroy();

    expect(steps).toEqual([
      'stop accepting',
      'announce sessions',
      'announce terminals',
      'close sockets',
      'close watchers',
      'close subprocesses',
      'close PTYs',
    ]);
  });

  it('runs once, however many times it is asked — S-14, plan 12 S-98', async () => {
    const { steps, gateway, sessions, terminals, watches } = halves();
    const shutdown = new GracefulShutdown(
      gateway,
      sessions,
      terminals,
      new RecordingLogger().logger,
      watches,
    );

    await Promise.all([shutdown.shutdown(), shutdown.shutdown()]);
    await shutdown.onModuleDestroy();

    expect(steps).toHaveLength(7);
  });

  it('says what it closed, sessions and terminals both', async () => {
    const { gateway, sessions, terminals, watches } = halves();
    const log = new RecordingLogger();

    await new GracefulShutdown(gateway, sessions, terminals, log.logger, watches).shutdown();

    expect(log.withOp('server.shutdown').at(-1)).toMatchObject({
      level: 'info',
      announced: 2,
      terminalsAnnounced: 5,
      sockets: 3,
      watchers: 4,
      closed: 2,
      failed: 0,
      terminalsReleased: 5,
    });
  });

  it('warns when a subprocess did not close cleanly', async () => {
    const { gateway, sessions, terminals, watches } = halves(1);
    const log = new RecordingLogger();

    await new GracefulShutdown(gateway, sessions, terminals, log.logger, watches).shutdown();

    expect(log.withOp('server.shutdown').at(-1)).toMatchObject({ level: 'warn', failed: 1 });
  });
});
