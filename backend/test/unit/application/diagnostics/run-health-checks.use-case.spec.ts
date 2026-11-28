import { describe, expect, it } from 'vitest';

import {
  HEALTH_CACHE_MS,
  HEALTH_RUNS_PER_MINUTE,
  RunHealthChecksUseCase,
} from '@application/diagnostics';
import type { HealthCheck, HealthRunLog } from '@application/diagnostics';
import { HealthCheckUnknownError, HealthRunRateLimitedError } from '@domain/diagnostics';
import type { HealthOutcome } from '@domain/diagnostics';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { LOG_STARTED, ONE_OPERATOR, OPERATOR, SOMEBODY } from '../../../support/fakes/log-buffer';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';

/** A check that answers what it is told, counting how often it ran. */
class ScriptedCheck implements HealthCheck {
  readonly category = 'server';
  readonly timeoutMs = 3_000;
  runs = 0;
  on = true;

  constructor(
    readonly id: string,
    private readonly answer: () => Promise<HealthOutcome> = () =>
      Promise.resolve({ status: 'ok', messageKey: 'diagnostics.check.database' }),
    readonly engine?: { readonly id: string; readonly displayName: string },
  ) {}

  available(): boolean {
    return this.on;
  }

  run(): Promise<HealthOutcome> {
    this.runs += 1;
    return this.answer();
  }
}

/** A promise the test settles when it decides. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

function setup(checks: readonly HealthCheck[]) {
  const clock = new FixedClock(LOG_STARTED);
  const scheduler = new ManualScheduler();
  const logged: string[] = [];
  const log: HealthRunLog = {
    crashed: (check) => logged.push(`crashed:${check}`),
    timedOut: (check, ms) => logged.push(`timedOut:${check}:${String(ms)}`),
  };
  const health = new RunHealthChecksUseCase(checks, ONE_OPERATOR, clock, scheduler, log);
  return { health, clock, scheduler, logged };
}

describe('the executor of the health of the installation — plan 18, B-24', () => {
  it('runs every check in parallel; the one that does not answer is a timeout, the others are not held — S-84', async () => {
    const hanging = new ScriptedCheck('hanging', () => new Promise<HealthOutcome>(() => undefined));
    const fast = new ScriptedCheck('fast');
    const { health, scheduler, logged } = setup([hanging, fast]);

    const pending = health.read(SOMEBODY, 't-1');
    await settle();
    expect(fast.runs).toBe(1);
    expect(hanging.runs).toBe(1);
    scheduler.fire();
    const report = await pending;

    expect(report.items.map((item) => [item.id, item.status, item.reason])).toEqual([
      ['hanging', 'timeout', 'HEALTH_CHECK_TIMEOUT'],
      ['fast', 'ok', undefined],
    ]);
    expect(report.items[0]?.messageKey).toBe('diagnostics.reason.checkTimeout');
    expect(report.status).toBe('fail');
    expect(logged).toEqual(['timedOut:hanging:3000']);
  });

  it('turns a check that throws into a fail of its own item, and the report goes out — S-85', async () => {
    const broken = new ScriptedCheck('broken', () => Promise.reject(new Error('boom')));
    const fine = new ScriptedCheck('fine');
    const { health, logged, scheduler } = setup([broken, fine]);

    const report = await health.read(SOMEBODY, null);

    expect(report.items).toEqual([
      expect.objectContaining({
        id: 'broken',
        status: 'fail',
        reason: 'HEALTH_CHECK_CRASHED',
        messageKey: 'diagnostics.reason.checkCrashed',
        fixKey: 'diagnostics.fix.checkCrashed',
      }),
      expect.objectContaining({ id: 'fine', status: 'ok' }),
    ]);
    expect(report).not.toHaveProperty('traceId');
    expect(logged).toEqual(['crashed:broken']);
    expect(scheduler.armed).toBe(0);
  });

  it('aggregates the items into the verdict — S-86', async () => {
    const { health } = setup([
      new ScriptedCheck('a', () => Promise.resolve({ status: 'warn', reason: 'HEALTH_DISK_LOW' })),
      new ScriptedCheck('b', () => Promise.resolve({ status: 'skipped', messageKey: 'x.y.z' })),
    ]);

    expect((await health.read(SOMEBODY, null)).status).toBe('warn');
  });

  it('answers from the last run inside the cache, and runs again after it — S-87', async () => {
    const check = new ScriptedCheck('database');
    const { health, clock } = setup([check]);

    const first = await health.read(SOMEBODY, 't-1');
    const second = await health.read(OPERATOR, 't-2');
    clock.advance(HEALTH_CACHE_MS - 1);
    const third = await health.read(SOMEBODY, 't-3');
    clock.advance(1);
    const fourth = await health.read(SOMEBODY, 't-4');

    expect(check.runs).toBe(2);
    expect([first.cached, second.cached, third.cached, fourth.cached]).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(second.traceId).toBe('t-1');
    expect(fourth.traceId).toBe('t-4');
    expect(first.checkedAt).toBe(LOG_STARTED.toISOString());
  });

  it('makes two runs asked together one execution, both answered with it — S-89', async () => {
    const gate = deferred<HealthOutcome>();
    const check = new ScriptedCheck('slow', () => gate.promise);
    const { health } = setup([check]);

    const one = health.run(SOMEBODY, 't-1');
    const two = health.run(OPERATOR, 't-2');
    const three = health.read(SOMEBODY, 't-3');
    gate.resolve({ status: 'ok', messageKey: 'diagnostics.check.database' });

    const reports = await Promise.all([one, two, three]);
    expect(check.runs).toBe(1);
    expect(reports.map((report) => report.traceId)).toEqual(['t-1', 't-1', 't-1']);
  });

  it('paces "check again" at six a minute per user, saying how long to wait — S-88', async () => {
    const { health, clock } = setup([new ScriptedCheck('a')]);

    for (let run = 0; run < HEALTH_RUNS_PER_MINUTE; run += 1) {
      await health.run(SOMEBODY, null);
      clock.advance(1_000);
    }

    await expect(health.run(SOMEBODY, null)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'health', limit: 6, retryAfterSeconds: 54 },
    });
    await expect(health.run(OPERATOR, null)).resolves.toMatchObject({ cached: false });
    await expect(health.run(SOMEBODY, null)).rejects.toBeInstanceOf(HealthRunRateLimitedError);
    clock.advance(54_000);
    await expect(health.run(SOMEBODY, null)).resolves.toMatchObject({ cached: false });
  });

  it('runs only the checks named, and refreshes them in the cached report', async () => {
    let status: HealthOutcome['status'] = 'ok';
    const flipping = new ScriptedCheck('flipping', () =>
      Promise.resolve({ status, messageKey: 'diagnostics.check.push' }),
    );
    const other = new ScriptedCheck('other');
    const { health } = setup([flipping, other]);

    await health.read(SOMEBODY, null);
    status = 'warn';
    const only = await health.run(SOMEBODY, 't-9', ['flipping']);

    expect(only.items.map((item) => item.id)).toEqual(['flipping']);
    expect(only.status).toBe('warn');
    expect(other.runs).toBe(1);
    const cached = await health.read(SOMEBODY, null);
    expect(cached.cached).toBe(true);
    expect(cached.items.map((item) => [item.id, item.status])).toEqual([
      ['flipping', 'warn'],
      ['other', 'ok'],
    ]);
  });

  it('runs a named check with no report cached yet, keeping nothing of it as the report', async () => {
    const check = new ScriptedCheck('a');
    const { health } = setup([check]);

    await health.run(SOMEBODY, null, ['a']);
    await health.read(SOMEBODY, null);

    expect(check.runs).toBe(2);
  });

  it('refuses a name that is no check — and spends no slot of the pace', async () => {
    const { health } = setup([new ScriptedCheck('a')]);

    for (let run = 0; run < 10; run += 1) {
      await expect(health.run(SOMEBODY, null, ['a', 'nope'])).rejects.toBeInstanceOf(
        HealthCheckUnknownError,
      );
    }
    await expect(health.run(SOMEBODY, null, [])).resolves.toMatchObject({ items: [{ id: 'a' }] });
  });

  it('leaves out the check of a module that is off — S-105', async () => {
    const off = new ScriptedCheck('terminals');
    off.on = false;
    const { health } = setup([new ScriptedCheck('watchers'), off]);

    expect((await health.read(SOMEBODY, null)).items.map((item) => item.id)).toEqual(['watchers']);
    await expect(health.run(SOMEBODY, null, ['terminals'])).rejects.toBeInstanceOf(
      HealthCheckUnknownError,
    );
  });

  it('names the engine of an engine item, in the item and in its params', async () => {
    const engine = { id: 'acme', displayName: 'Acme Agent' };
    const { health } = setup([
      new ScriptedCheck(
        'engine:acme',
        () =>
          Promise.resolve({
            status: 'fail',
            reason: 'HEALTH_AGENT_NOT_INSTALLED',
            params: { agent: 'Acme Agent' },
          }),
        engine,
      ),
    ]);

    const [item] = (await health.read(SOMEBODY, null)).items;
    expect(item).toMatchObject({ engine, params: { agent: 'Acme Agent', engine: 'acme' } });
    expect(item).not.toHaveProperty('fixKey');
  });

  it('filters what reveals the machine by role — S-108', async () => {
    const { health } = setup([
      new ScriptedCheck('process', () =>
        Promise.resolve({
          status: 'ok',
          messageKey: 'diagnostics.check.process',
          details: { version: '1.0.0' },
          operator: { details: { pid: 42 } },
        }),
      ),
    ]);

    const somebody = await health.read(SOMEBODY, null);
    const operator = await health.read(OPERATOR, null);

    expect(somebody.items[0]?.details).toEqual({ version: '1.0.0' });
    expect(operator.items[0]?.details).toEqual({ version: '1.0.0', pid: 42 });
  });

  it('measures how long each check took', async () => {
    const clock = new FixedClock(LOG_STARTED);
    const check = new ScriptedCheck('slow', () => {
      clock.advance(250);
      return Promise.resolve({ status: 'ok', messageKey: 'diagnostics.check.disk' });
    });
    const health = new RunHealthChecksUseCase([check], ONE_OPERATOR, clock, new ManualScheduler(), {
      crashed: () => undefined,
      timedOut: () => undefined,
    });

    expect((await health.read(SOMEBODY, null)).items[0]?.durationMs).toBe(250);
  });
});
