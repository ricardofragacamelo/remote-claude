import { describe, expect, it, vi } from 'vitest';

import { SessionUsageAdapter } from '@adapter/outbound/usage/session-usage.adapter';
import type { RecordTurnUsageUseCase } from '@application/usage';
import { ConversationRef } from '@domain/engine';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { aTurn } from '../../../../support/usage/usage-fixtures';

const CONVERSATION = ConversationRef.create('claude', 'conv-1');

/** A use case whose two methods answer what the test tells them to. */
function aRecording(
  execute: () => Promise<boolean>,
  baselineOf: () => Promise<Readonly<Record<string, unknown>> | null> = () => Promise.resolve(null),
) {
  const recording = { execute: vi.fn(execute), baselineOf: vi.fn(baselineOf) };
  return { recording, useCase: recording as unknown as RecordTurnUsageUseCase };
}

function anAdapter(recording: RecordTurnUsageUseCase) {
  const log = new RecordingLogger();
  return { adapter: new SessionUsageAdapter(recording, log.logger), log };
}

describe('SessionUsageAdapter.record — plan 16, B-07', () => {
  it('records the turn and logs ids, models, counts and cost at debug — S-26', async () => {
    const { recording, useCase } = aRecording(() => Promise.resolve(true));
    const { adapter, log } = anAdapter(useCase);
    const turn = aTurn();

    await adapter.record(turn);

    expect(recording.execute).toHaveBeenCalledWith(turn);
    const lines = log.withOp('usage.record');
    expect(lines.map((line) => line.level)).toEqual(['debug', 'debug']);
    expect(lines[0]).toMatchObject({
      turnId: 'turn-1',
      sessionId: 'session-1',
      engine: 'claude',
      conversationId: 'conv-1',
      costBasis: 'exact',
      costUsd: '0.500000',
      models: ['opus'],
      tokens: 30,
    });
    expect(lines[1]).toMatchObject({ turnId: 'turn-1', written: true });
  });

  it('never logs a word of what the turn said — S-26', async () => {
    const { useCase } = aRecording(() => Promise.resolve(true));
    const { adapter, log } = anAdapter(useCase);

    await adapter.record(aTurn({ workspacePath: '/srv/secret-project', userId: 'auth|alice' }));

    const written = JSON.stringify(log.withOp('usage.record'));
    expect(written).not.toContain('secret-project');
    expect(written).not.toContain('prompt');
  });

  it('logs a turn of unknown cost with a null cost', async () => {
    const { useCase } = aRecording(() => Promise.resolve(false));
    const { adapter, log } = anAdapter(useCase);
    const turn = aTurn({
      cost: null,
      costBasis: 'baselineUnknown',
      models: [{ model: 'opus', canonicalModel: null, tokens: {}, cost: null, priceBasis: null }],
    });

    await adapter.record(turn);

    expect(log.withOp('usage.record')[0]).toMatchObject({
      costUsd: null,
      models: ['opus'],
      tokens: 0,
    });
    expect(log.withOp('usage.record')[1]).toMatchObject({ written: false });
  });

  it('swallows a failing write, logging error with the turnId — S-25', async () => {
    const { useCase } = aRecording(() => Promise.reject(new Error('the database is gone')));
    const { adapter, log } = anAdapter(useCase);

    await expect(adapter.record(aTurn())).resolves.toBeUndefined();

    const failure = log.withOp('usage.record').find((line) => line.level === 'error');
    expect(failure).toMatchObject({ turnId: 'turn-1', sessionId: 'session-1' });
  });
});

describe('SessionUsageAdapter.baselineOf — plan 16, D-02', () => {
  it('answers the baseline the use case found, and logs that it found one', async () => {
    const baseline = { v: 1, models: {} };
    const { recording, useCase } = aRecording(
      () => Promise.resolve(true),
      () => Promise.resolve(baseline),
    );
    const { adapter, log } = anAdapter(useCase);

    await expect(adapter.baselineOf(CONVERSATION)).resolves.toBe(baseline);

    expect(recording.baselineOf).toHaveBeenCalledWith('claude', 'conv-1');
    expect(log.withOp('usage.baseline')[0]).toMatchObject({
      level: 'debug',
      engine: 'claude',
      conversationId: 'conv-1',
      found: true,
    });
  });

  it('answers null when there is none', async () => {
    const { useCase } = aRecording(() => Promise.resolve(true));
    const { adapter, log } = anAdapter(useCase);

    await expect(adapter.baselineOf(CONVERSATION)).resolves.toBeNull();
    expect(log.withOp('usage.baseline')[0]).toMatchObject({ found: false });
  });

  it('answers null and logs error when the read fails, never rejecting', async () => {
    const { useCase } = aRecording(
      () => Promise.resolve(true),
      () => Promise.reject(new Error('the database is gone')),
    );
    const { adapter, log } = anAdapter(useCase);

    await expect(adapter.baselineOf(CONVERSATION)).resolves.toBeNull();
    expect(log.withOp('usage.baseline')[0]).toMatchObject({
      level: 'error',
      conversationId: 'conv-1',
    });
  });
});
