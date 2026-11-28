import { EventEmitter } from 'node:events';

import type pg from 'pg';
import { describe, expect, it } from 'vitest';

import { DatabaseLifecycle } from '@infra/modules/database.module';
import { RecordingLogger } from '../../../support/fakes/recording-logger';

/** A pool that only emits — the lifecycle reads nothing else of it at construction. */
function emittingPool(): pg.Pool {
  return new EventEmitter() as unknown as pg.Pool;
}

describe('DatabaseLifecycle — the pool error listener (plan 18, F3)', () => {
  it('logs an idle client lost with the database instead of letting the event go unheard — S-90', () => {
    const pool = emittingPool();
    const recording = new RecordingLogger();
    new DatabaseLifecycle(pool, recording.logger);

    const lost = Object.assign(new Error('terminating connection due to administrator command'), {
      code: '57P01',
    });

    expect(() => pool.emit('error', lost)).not.toThrow();
    expect(recording.withOp('db.pool.idleClientError')).toEqual([
      expect.objectContaining({ level: 'warn', code: '57P01' }),
    ]);
  });

  it('logs an error that carries no code', () => {
    const pool = emittingPool();
    const recording = new RecordingLogger();
    new DatabaseLifecycle(pool, recording.logger);

    pool.emit('error', new Error('socket hang up'));

    expect(recording.withOp('db.pool.idleClientError')).toEqual([
      expect.objectContaining({ level: 'warn' }),
    ]);
  });
});
