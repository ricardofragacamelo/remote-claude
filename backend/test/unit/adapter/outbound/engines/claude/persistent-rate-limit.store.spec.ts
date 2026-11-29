import { describe, expect, it, vi } from 'vitest';

import { PersistentRateLimitStore } from '@adapter/outbound/engines/claude/persistent-rate-limit.store';
import type { RateLimitWindow } from '@domain/engines/claude';
import type { Database } from '@infra/database/connection';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

const EARLIER = new Date('2026-11-29T12:00:00.000Z');
const LATER = new Date('2026-11-29T12:05:00.000Z');

function aWindow(overrides: Partial<RateLimitWindow> = {}): RateLimitWindow {
  return {
    kind: 'five_hour',
    status: 'allowedWarning',
    utilizationPercent: 82,
    resetsAt: new Date('2026-11-29T15:00:00.000Z'),
    observedAt: LATER,
    ...overrides,
  };
}

/** A query builder that describes itself and settles with [outcome]. */
function aQuery<T>(outcome: () => Promise<T>) {
  return {
    toSQL: () => ({ sql: 'select 1', params: [] }),
    then: (resolve: (value: T) => unknown, reject: (error: unknown) => unknown) =>
      outcome().then(resolve, reject),
  };
}

/** A database whose load answers [rows] and whose every write settles with [write]. */
function aDatabase(
  rows: () => Promise<readonly Record<string, unknown>[]>,
  write: () => Promise<unknown> = () => Promise.resolve(undefined),
) {
  const written: Record<string, unknown>[] = [];
  const db = {
    select: vi.fn(() => ({ from: vi.fn(() => aQuery(rows)) })),
    insert: vi.fn(() => ({
      values: vi.fn((values: Record<string, unknown>) => {
        written.push(values);
        return { onConflictDoUpdate: vi.fn(() => aQuery(write)) };
      }),
    })),
  };
  return { db: db as unknown as Database, written };
}

function aStore(database: ReturnType<typeof aDatabase>) {
  const log = new RecordingLogger();
  const store = new PersistentRateLimitStore(
    aPersistenceContext(database.db, { logger: log.logger }),
  );
  return { store, log };
}

/** Lets the write a reading started in the background settle. */
async function settled(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

const NO_ROWS = () => Promise.resolve([]);

describe('PersistentRateLimitStore — plan 16, B-11, D-09', () => {
  it('keeps a reading in memory and writes it through', async () => {
    const database = aDatabase(NO_ROWS);
    const { store } = aStore(database);

    store.observe(aWindow({ displayName: 'Fable' }));
    await settled();

    expect(store.current()).toEqual([aWindow({ displayName: 'Fable' })]);
    expect(database.written).toEqual([
      {
        kind: 'five_hour',
        status: 'allowedWarning',
        utilizationPercent: 82,
        resetsAt: new Date('2026-11-29T15:00:00.000Z'),
        observedAt: LATER,
        displayName: 'Fable',
      },
    ]);
  });

  it('writes a window with no label as a null label', async () => {
    const database = aDatabase(NO_ROWS);
    const { store } = aStore(database);

    store.observe(aWindow());
    await settled();

    expect(database.written[0]?.['displayName']).toBeNull();
  });

  it('never lets an older reading replace a newer one — S-56', async () => {
    const database = aDatabase(NO_ROWS);
    const { store } = aStore(database);

    store.observe(aWindow({ observedAt: LATER, utilizationPercent: 90 }));
    store.observe(aWindow({ observedAt: EARLIER, utilizationPercent: 10 }));
    await settled();

    expect(store.current()).toEqual([aWindow({ observedAt: LATER, utilizationPercent: 90 })]);
    expect(database.written).toHaveLength(1);
  });

  it('lets a newer reading replace an older one', async () => {
    const database = aDatabase(NO_ROWS);
    const { store } = aStore(database);

    store.observe(aWindow({ observedAt: EARLIER, utilizationPercent: 10 }));
    store.observe(aWindow({ observedAt: LATER, utilizationPercent: 90 }));
    await settled();

    expect(store.current()).toEqual([aWindow({ observedAt: LATER, utilizationPercent: 90 })]);
    expect(database.written).toHaveLength(2);
  });

  it('changes nothing, and writes once, for the same reading twice — S-57', async () => {
    const database = aDatabase(NO_ROWS);
    const { store } = aStore(database);

    store.observe(aWindow());
    store.observe(aWindow({ utilizationPercent: 99 }));
    await settled();

    expect(store.current()).toEqual([aWindow()]);
    expect(database.written).toHaveLength(1);
  });

  it('keeps each window apart', () => {
    const { store } = aStore(aDatabase(NO_ROWS));

    store.observe(aWindow());
    store.observe(aWindow({ kind: 'seven_day' }));

    expect(store.current().map((window) => window.kind)).toEqual(['five_hour', 'seven_day']);
  });

  it('logs warn when a write fails, and still shows the reading', async () => {
    const database = aDatabase(NO_ROWS, () => Promise.reject(new Error('the database is gone')));
    const { store, log } = aStore(database);

    store.observe(aWindow());
    await settled();

    expect(store.current()).toEqual([aWindow()]);
    expect(log.withOp('claude.rateLimits.observe')[0]).toMatchObject({
      level: 'warn',
      engine: 'claude',
      kind: 'five_hour',
    });
  });

  it('loads at boot what the last run kept, a status it does not know read as allowed', async () => {
    const database = aDatabase(() =>
      Promise.resolve([
        { ...aWindow(), displayName: null },
        { ...aWindow({ kind: 'model_scoped:fable', status: 'rejected' }), displayName: 'Fable' },
        { ...aWindow({ kind: 'seven_day' }), status: 'exhausted', displayName: null },
      ]),
    );
    const { store } = aStore(database);

    await store.onApplicationBootstrap();

    expect(store.current()).toEqual([
      aWindow(),
      aWindow({ kind: 'model_scoped:fable', status: 'rejected', displayName: 'Fable' }),
      aWindow({ kind: 'seven_day', status: 'allowed' }),
    ]);
    expect(database.written).toHaveLength(0);
  });

  it('logs warn when the load fails, and never rejects', async () => {
    const database = aDatabase(() => Promise.reject(new Error('the database is gone')));
    const { store, log } = aStore(database);

    await expect(store.onApplicationBootstrap()).resolves.toBeUndefined();

    expect(store.current()).toEqual([]);
    expect(log.withOp('claude.rateLimits.load')[0]).toMatchObject({
      level: 'warn',
      engine: 'claude',
    });
  });

  it('never lets a loaded row replace a newer reading already seen — S-56', async () => {
    const database = aDatabase(() =>
      Promise.resolve([{ ...aWindow({ observedAt: EARLIER }), displayName: null }]),
    );
    const { store } = aStore(database);

    store.observe(aWindow({ observedAt: LATER }));
    await store.onApplicationBootstrap();

    expect(store.current()).toEqual([aWindow({ observedAt: LATER })]);
  });
});
