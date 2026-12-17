import { describe, expect, it } from 'vitest';

import { ChangeLogLevelUseCase, ReadCapabilitiesUseCase } from '@application/diagnostics';
import type { LogLevelControl } from '@application/diagnostics';
import { UserId } from '@domain/auth';
import { LogTrailUnavailableError, OperatorRequiredError } from '@domain/diagnostics';
import type { LogLevel } from '@domain/diagnostics';
import {
  LogBuffer,
  LOG_STARTED,
  ONE_OPERATOR,
  OPERATOR,
  SOMEBODY,
} from '../../../support/fakes/log-buffer';

class FakeControl implements LogLevelControl {
  level: LogLevel;
  readonly configured: LogLevel = 'info';

  constructor() {
    this.level = this.configured;
  }

  current(): LogLevel {
    return this.level;
  }

  set(level: LogLevel): void {
    this.level = level;
  }
}

function setup() {
  const buffer = new LogBuffer();
  const control = new FakeControl();
  const levels = new ChangeLogLevelUseCase(buffer.reading, control, buffer.trail, buffer.clock);
  return { buffer, control, levels };
}

describe('the level of the backend in execution — plan 18, B-15, D-06', () => {
  it('starts at the configured level, unchanged by anybody', () => {
    expect(setup().levels.read(OPERATOR)).toEqual({
      current: 'info',
      configured: 'info',
      elevatedSince: null,
      changedBy: null,
    });
  });

  it('raises the level with no deadline, saying who and since when, and writes the trail — S-51', async () => {
    const { buffer, control, levels } = setup();

    const state = await levels.change(OPERATOR, 'debug');

    expect(control.level).toBe('debug');
    expect(state).toEqual({
      current: 'debug',
      configured: 'info',
      elevatedSince: LOG_STARTED.toISOString(),
      changedBy: OPERATOR.value,
    });
    expect(buffer.trailEvents.appended.map((event) => event.snapshot())).toMatchObject([
      {
        kind: 'diagnostics.logLevelChanged',
        userId: OPERATOR,
        subjectId: 'backend',
        details: { from: 'info', to: 'debug' },
      },
    ]);
  });

  it('goes back to `LOG_LEVEL`, written too, and forgets who changed it — S-52', async () => {
    const { buffer, control, levels } = setup();
    await levels.change(OPERATOR, 'trace');

    const state = await levels.revert(OPERATOR);

    expect(control.level).toBe('info');
    expect(state.elevatedSince).toBeNull();
    expect(state.changedBy).toBeNull();
    expect(buffer.trailEvents.appended.map((event) => event.details)).toEqual([
      { from: 'info', to: 'trace' },
      { from: 'trace', to: 'info' },
    ]);
  });

  it('writes nothing for the level already in force, nor for going back from it — S-55', async () => {
    const { buffer, levels } = setup();

    await levels.change(OPERATOR, 'debug');
    await levels.change(OPERATOR, 'debug');
    await levels.revert(OPERATOR);
    await levels.revert(OPERATOR);

    expect(buffer.trailEvents.kinds).toHaveLength(2);
  });

  it('keeps when it first left the configured level while it moves between others', async () => {
    const { buffer, levels } = setup();
    await levels.change(OPERATOR, 'debug');
    buffer.clock.advance(60_000);

    const state = await levels.change(OPERATOR, 'trace');

    expect(state.elevatedSince).toBe(LOG_STARTED.toISOString());
    expect(state.changedBy).toBe(OPERATOR.value);
  });

  it('lets the last of two operators win, and says it was them — S-56', async () => {
    const buffer = new LogBuffer({}, { configured: true, isOperator: () => true });
    const second = UserId.create('auth|second');
    const operators = new ChangeLogLevelUseCase(
      buffer.reading,
      new FakeControl(),
      buffer.trail,
      buffer.clock,
    );

    const [first, last] = await Promise.all([
      operators.change(OPERATOR, 'debug'),
      operators.change(second, 'trace'),
    ]);

    expect(first.current).toBe('debug');
    expect(last).toMatchObject({ current: 'trace', changedBy: second.value });
    expect(operators.state()).toMatchObject({ current: 'trace', changedBy: second.value });
    expect(buffer.trailEvents.appended.map((event) => event.details)).toEqual([
      { from: 'info', to: 'debug' },
      { from: 'debug', to: 'trace' },
    ]);
  });

  it('does not change the level when the trail cannot record it — 503', async () => {
    const { buffer, control, levels } = setup();
    buffer.trailEvents.failure = new Error('database down');

    await expect(levels.change(OPERATOR, 'debug')).rejects.toBeInstanceOf(LogTrailUnavailableError);
    expect(control.level).toBe('info');

    buffer.trailEvents.failure = null;
    await expect(levels.change(OPERATOR, 'debug')).resolves.toMatchObject({ current: 'debug' });
  });

  it('refuses whoever is not an operator, before anything — S-54', async () => {
    const { buffer, control, levels } = setup();

    expect(() => levels.read(SOMEBODY)).toThrow(OperatorRequiredError);
    expect(() => levels.change(SOMEBODY, 'debug')).toThrow(OperatorRequiredError);
    expect(() => levels.revert(SOMEBODY)).toThrow(OperatorRequiredError);
    expect(control.level).toBe('info');
    expect(buffer.trailEvents.kinds).toEqual([]);
  });
});

describe('what the screen may do for a caller — S-06, S-07', () => {
  it('tells an operator the level and the buffer', async () => {
    const { buffer, levels } = setup();
    buffer.writeMany(3);
    await levels.change(OPERATOR, 'debug');

    const capabilities = new ReadCapabilitiesUseCase(ONE_OPERATOR, buffer.store, levels).execute(
      OPERATOR,
    );

    expect(capabilities).toEqual({
      operator: true,
      operatorsConfigured: true,
      logLevel: levels.state(),
      buffer: {
        enabled: true,
        bytes: buffer.store.stats().bytes,
        oldestAt: new Date(LOG_STARTED.getTime() + 1).toISOString(),
        startedAt: LOG_STARTED.toISOString(),
        evicted: 0,
      },
    });
  });

  it('tells anybody else only that they are not one, and whether anybody is', () => {
    const { buffer, levels } = setup();

    expect(
      new ReadCapabilitiesUseCase(ONE_OPERATOR, buffer.store, levels).execute(SOMEBODY),
    ).toEqual({
      operator: false,
      operatorsConfigured: true,
    });
    expect(
      new ReadCapabilitiesUseCase(
        { configured: false, isOperator: () => false },
        buffer.store,
        levels,
      ).execute(OPERATOR),
    ).toEqual({ operator: false, operatorsConfigured: false });
  });

  it('says an empty buffer holds nothing yet', () => {
    const { buffer, levels } = setup();

    expect(
      new ReadCapabilitiesUseCase(ONE_OPERATOR, buffer.store, levels).execute(OPERATOR).buffer
        ?.oldestAt,
    ).toBeNull();
  });
});

/** A control whose `LOG_LEVEL` the settings screen changes (ADR-033). */
class ConfigurableControl implements LogLevelControl {
  private level: LogLevel = 'info';
  private configuredLevel: LogLevel = 'info';

  get configured(): LogLevel {
    return this.configuredLevel;
  }

  current(): LogLevel {
    return this.level;
  }

  set(level: LogLevel): void {
    this.level = level;
  }

  /** Puts `LOG_LEVEL` at `level`, and says what it was. */
  configure(level: LogLevel): LogLevel {
    const previous = this.configuredLevel;
    this.configuredLevel = level;
    return previous;
  }
}

describe('LOG_LEVEL changed on the settings screen — ADR-033', () => {
  function configurable() {
    const buffer = new LogBuffer();
    const control = new ConfigurableControl();
    const levels = new ChangeLogLevelUseCase(buffer.reading, control, buffer.trail, buffer.clock);
    return { buffer, control, levels };
  }

  it('moves a backend at the old configured level to the new one — S-75', () => {
    const { control, levels } = configurable();

    levels.configuredChanged(control.configure('warn'));

    expect(levels.state()).toEqual({
      current: 'warn',
      configured: 'warn',
      elevatedSince: null,
      changedBy: null,
    });
  });

  it('keeps a raise where the operator put it, and "back to configured" goes to the new value — S-76', async () => {
    const { control, levels } = configurable();
    await levels.change(OPERATOR, 'trace');

    levels.configuredChanged(control.configure('warn'));

    expect(levels.state()).toMatchObject({
      current: 'trace',
      configured: 'warn',
      changedBy: OPERATOR.value,
    });

    await levels.revert(OPERATOR);

    expect(control.current()).toBe('warn');
    expect(levels.state().elevatedSince).toBeNull();
  });

  it('ends a raise the new configured level equals — S-77', async () => {
    const { control, levels } = configurable();
    await levels.change(OPERATOR, 'debug');

    levels.configuredChanged(control.configure('debug'));

    expect(levels.state()).toEqual({
      current: 'debug',
      configured: 'debug',
      elevatedSince: null,
      changedBy: null,
    });
  });

  it('leaves a backend that is at neither the old nor the new level where it is', () => {
    const { control, levels } = configurable();
    control.set('error');

    levels.configuredChanged(control.configure('warn'));

    expect(control.current()).toBe('error');
  });
});
